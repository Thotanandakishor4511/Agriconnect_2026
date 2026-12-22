import { rangeStart } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../supabase-client';
import { hasValidLimit, lower, paginateRows } from '../../supabase-helpers';
import type { CommissionListParams, CommissionRuleInput, CommissionsContract } from './commissions.contract';
import { createCommissionsRepository, type CommissionRuleWriteRow } from './commissions.repository';

/** Public commissions contract (`AgriApi['commissions']`). */
export type CommissionsService = CommissionsContract;

/**
 * Business operations for commissions: profile summaries, admin ledger list and
 * settlement status changes, plus commission rule management.
 */
export function createCommissionsService(sb: AgriSupabaseClient): CommissionsService {
  const repo = createCommissionsRepository(sb);

  return {
    /** Returns a profile's commission summary for a date range (default yearly). */
    async getCommissionSummaryByProfileId(profileId, range = 'yearly') {
      return repo.getCommissionSummaryForProfileById(profileId, range);
    },

    /** Lists enriched commission entries with status/role/range filters, text search and pagination. */
    async listCommissionEntries(params: CommissionListParams = {}) {
      const search = lower(params.search).trim();
      const rows = await repo.listCommissionLedgerEntries({
        status: params.status,
        role: params.role,
        fromIso: params.range ? rangeStart(params.range).toISOString() : undefined,
        search,
        limit: params.limit,
        offset: params.offset,
      });
      const enriched = await repo.enrichCommissionLedgerEntries(rows);
      if (!search) return hasValidLimit(params.limit) ? enriched : paginateRows(enriched, params);
      const filtered = enriched.filter((e) =>
        [e.profile_name, e.order_no, e.product_name, e.farmer_name].map(lower).join(' ').includes(search),
      );
      return paginateRows(filtered, params);
    },

    /** Marks one commission ledger entry as paid or pending through the SQL RPC. */
    async updateCommissionEntryStatusById(entryId, status) {
      await repo.updateCommissionEntryStatusViaRpc(entryId, status);
    },

    /** Lists every commission rule. */
    async listCommissionRules() {
      return repo.listCommissionRuleRows();
    },

    /** Validates and creates/updates a commission rule (percentage capped at 100). */
    async saveCommissionRule(input: CommissionRuleInput) {
      if (input.rate_value <= 0) throw new Error('Rate must be greater than zero');
      if (input.rate_type === 'percentage' && input.rate_value > 100) throw new Error('Percentage rate cannot exceed 100');
      const payload: CommissionRuleWriteRow = {
        role: input.role,
        product_id: input.product_id || null,
        category_id: input.category_id || null,
        rate_type: input.rate_type,
        rate_value: input.rate_value,
        is_active: input.is_active ?? true,
      };
      return input.id ? repo.updateCommissionRuleRowById(input.id, payload) : repo.insertCommissionRuleRow(payload);
    },

    /** Deletes one commission rule. */
    async deleteCommissionRuleById(ruleId) {
      await repo.deleteCommissionRuleRowById(ruleId);
    },
  };
}
