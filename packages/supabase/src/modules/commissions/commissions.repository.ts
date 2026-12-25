import {
  rangeStart,
  round2,
  type CommissionEntryView,
  type CommissionLedgerEntry,
  type CommissionRule,
  type CommissionStatus,
  type CommissionSummary,
  type Farmer,
  type Order,
  type OrderItem,
  type ReportRange,
} from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../SupabaseClient';
import { applyRange, fetchAllRows, fetchInChunks, fetchProfilesByIds, hasValidLimit, indexById, unwrap } from '../../SupabaseHelpers';

/** Columns written when a commission rule is created or updated. */
export type CommissionRuleWriteRow = Pick<
  CommissionRule,
  'role' | 'product_id' | 'category_id' | 'rate_type' | 'rate_value' | 'is_active'
>;

/** Totals commission entries by status into a profile summary. */
function summariseCommission(entries: CommissionEntryView[]): CommissionSummary {
  const sum = (status?: CommissionStatus) =>
    round2(entries.filter((e) => !status || e.status === status).reduce((s, e) => s + Number(e.amount), 0));
  const earned = sum();
  const received = sum('received');
  return {
    earned,
    pending: sum('pending'),
    approved: sum('approved'),
    received,
    balance: round2(earned - received),
    entries,
  };
}

/**
 * Data access for commissions: ledger reads, status RPCs and commission rule CRUD.
 */
export function createCommissionsRepository(sb: AgriSupabaseClient) {
  /** Attaches order, item, partner and farmer names to commission ledger entries. */
  async function enrichCommissionLedgerEntries(entries: CommissionLedgerEntry[]): Promise<CommissionEntryView[]> {
    if (!entries.length) return [];
    const [orders, items] = await Promise.all([
      fetchInChunks(entries.map((e) => e.order_id), (chunk) =>
        unwrap<Pick<Order, 'id' | 'order_no' | 'farmer_id' | 'created_at'>[]>(
          sb.from('orders').select('id, order_no, farmer_id, created_at').in('id', chunk),
        ),
      ),
      fetchInChunks(entries.map((e) => e.order_item_id), (chunk) =>
        unwrap<Pick<OrderItem, 'id' | 'product_name' | 'pack_size' | 'qty' | 'line_total'>[]>(
          sb.from('order_items').select('id, product_name, pack_size, qty, line_total').in('id', chunk),
        ),
      ),
    ]);
    const orderMap = indexById(orders);
    const itemMap = indexById(items);
    const farmers = await fetchInChunks(orders.map((o) => o.farmer_id), (chunk) =>
      unwrap<Pick<Farmer, 'id' | 'profile_id'>[]>(
        sb.from('farmers').select('id, profile_id').in('id', chunk),
      ),
    );
    const farmerProfile = new Map(farmers.map((f) => [f.id, f.profile_id]));
    const profiles = await fetchProfilesByIds(sb, [
      ...entries.map((e) => e.profile_id),
      ...farmers.map((f) => f.profile_id),
    ]);
    const profileMap = indexById(profiles);

    return entries.map((e) => {
      const order = orderMap.get(e.order_id);
      const item = itemMap.get(e.order_item_id);
      return {
        ...e,
        amount: Number(e.amount),
        order_no: order?.order_no ?? '—',
        order_date: order?.created_at ?? e.created_at,
        product_name: item?.product_name ?? '—',
        pack_size: item?.pack_size ?? '',
        qty: item?.qty ?? 0,
        line_total: Number(item?.line_total ?? 0),
        profile_name: profileMap.get(e.profile_id)?.full_name ?? '—',
        farmer_name: order ? profileMap.get(farmerProfile.get(order.farmer_id) ?? '')?.full_name ?? '—' : '—',
      };
    });
  }

  return {
    /** Attaches order, item, partner and farmer names to commission ledger entries. */
    enrichCommissionLedgerEntries,

    /** Reads a profile's commission ledger for a date range and returns its summary. */
    async getCommissionSummaryForProfileById(
      profileId: string,
      range: ReportRange = 'yearly',
    ): Promise<CommissionSummary> {
      const q = sb
        .from('commission_ledger')
        .select('*')
        .eq('profile_id', profileId)
        .gte('created_at', rangeStart(range).toISOString())
        .order('created_at', { ascending: false });
      const entries = await fetchAllRows<CommissionLedgerEntry>((from, to) => q.range(from, to));
      return summariseCommission(await enrichCommissionLedgerEntries(entries));
    },

    /**
     * Reads commission ledger entries filtered by status/role/start date,
     * newest first. Applies SQL pagination when no text search is present.
     */
    async listCommissionLedgerEntries(params: {
      status?: CommissionStatus;
      role?: CommissionRule['role'];
      fromIso?: string;
      search?: string;
      limit?: number;
      offset?: number;
    }): Promise<CommissionLedgerEntry[]> {
      let q = sb.from('commission_ledger').select('*');
      if (params.status) q = q.eq('status', params.status);
      if (params.role) q = q.eq('role', params.role);
      if (params.fromIso) q = q.gte('created_at', params.fromIso);
      const ordered = q.order('created_at', { ascending: false });
      if (!params.search?.trim()) {
        if (hasValidLimit(params.limit)) return unwrap<CommissionLedgerEntry[]>(applyRange(ordered, params));
        return fetchAllRows<CommissionLedgerEntry>((from, to) => ordered.range(from, to));
      }
      return fetchAllRows<CommissionLedgerEntry>((from, to) => ordered.range(from, to));
    },

    /** Calls the SQL RPC that marks a commission ledger entry paid/pending. */
    async updateCommissionEntryStatusViaRpc(entryId: string, status: CommissionStatus): Promise<void> {
      await unwrap(sb.rpc('set_commission_status', { p_entry_id: entryId, p_status: status }));
    },

    /** Reads every commission rule. */
    async listCommissionRuleRows(): Promise<CommissionRule[]> {
      return unwrap<CommissionRule[]>(sb.from('commission_rules').select('*'));
    },

    /** Inserts a new commission rule and returns the saved row. */
    async insertCommissionRuleRow(row: CommissionRuleWriteRow): Promise<CommissionRule> {
      return unwrap<CommissionRule>(sb.from('commission_rules').insert(row).select('*').single());
    },

    /** Updates one commission rule and returns the saved row. */
    async updateCommissionRuleRowById(ruleId: string, row: CommissionRuleWriteRow): Promise<CommissionRule> {
      return unwrap<CommissionRule>(sb.from('commission_rules').update(row).eq('id', ruleId).select('*').single());
    },

    /** Deletes one commission rule. */
    async deleteCommissionRuleRowById(ruleId: string): Promise<void> {
      await unwrap(sb.from('commission_rules').delete().eq('id', ruleId));
    },
  };
}

export type CommissionsRepository = ReturnType<typeof createCommissionsRepository>;
