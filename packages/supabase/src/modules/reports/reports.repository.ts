import type {
  CommissionLedgerEntry,
  Farmer,
  Order,
  OrderItem,
  Product,
  ProductVariant,
  Profile,
  QueryRow,
} from '@agriconnect/shared';
import type {
  InventoryStatusView,
  OrderSummaryView,
  VisitSummaryView,
} from '../../database.types';
import type { AgriSupabaseClient } from '../../supabase-client';
import { fetchProfiles, fetchVillages, unwrap } from '../../supabase-helpers';

/**
 * Data access for report queries. Each method fetches only the rows (or SQL
 * views) needed by one or more report cases; formatting/aggregation stays in
 * `reports.service.ts`.
 */
export function createReportsRepository(sb: AgriSupabaseClient) {
  return {
    /** Reads all farmers. */
    async listFarmerRows(): Promise<Farmer[]> {
      return unwrap<Farmer[]>(sb.from('farmers').select('*'));
    },

    /**
     * Reads orders created since an ISO timestamp. Optional status list filters
     * sales reports; optional ordering is supported for callers that need it.
     */
    async listOrdersCreatedSince(
      startIso: string,
      options: { statuses?: Order['status'][]; order?: 'asc' | 'desc' } = {},
    ): Promise<Order[]> {
      let q = sb.from('orders').select('*').gte('created_at', startIso);
      if (options.statuses?.length) q = q.in('status', options.statuses);
      if (options.order) q = q.order('created_at', { ascending: options.order === 'asc' });
      return unwrap<Order[]>(q);
    },

    /** Reads the denormalised order report rows from the `order_summary` SQL view. */
    async listOrderSummaryViewRowsSince(startIso: string): Promise<OrderSummaryView[]> {
      return unwrap<OrderSummaryView[]>(
        sb
          .from('order_summary')
          .select('*')
          .gte('created_at', startIso)
          .order('created_at', { ascending: false }),
      );
    },

    /** Reads order line items for the given order ids (empty list when no ids). */
    async listOrderItemRowsByOrderIds(orderIds: string[]): Promise<OrderItem[]> {
      if (!orderIds.length) return [];
      return unwrap<OrderItem[]>(sb.from('order_items').select('*').in('order_id', orderIds));
    },

    /** Reads all product variants. */
    async listProductVariantRows(): Promise<ProductVariant[]> {
      return unwrap<ProductVariant[]>(sb.from('product_variants').select('*'));
    },

    /** Reads all products. */
    async listProductRows(): Promise<Product[]> {
      return unwrap<Product[]>(sb.from('products').select('*'));
    },

    /** Reads all profiles (cached shared reference data). */
    async listProfileRows(): Promise<Profile[]> {
      return fetchProfiles(sb);
    },

    /** Reads all villages ordered by name (cached shared reference data). */
    async listVillageRows() {
      return fetchVillages(sb);
    },

    /** Reads the inventory report rows from the `inventory_status` SQL view. */
    async listInventoryStatusViewRows(): Promise<InventoryStatusView[]> {
      return unwrap<InventoryStatusView[]>(
        sb
          .from('inventory_status')
          .select(
            'variant_id, product_id, product_name, category_name, brand_name, pack_size, price, available_qty, reserved_qty, low_stock_threshold, stock_status, stock_value, is_active, inventory_id, image_url',
          )
          .order('product_name'),
      );
    },

    /**
     * Reads commission ledger rows created since an ISO timestamp. Optional
     * ordering covers both newest-first reports and order-insensitive rollups.
     */
    async listCommissionLedgerRowsCreatedSince(
      startIso: string,
      options: { order?: 'asc' | 'desc' } = {},
    ): Promise<CommissionLedgerEntry[]> {
      let q = sb.from('commission_ledger').select('*').gte('created_at', startIso);
      if (options.order) q = q.order('created_at', { ascending: options.order === 'asc' });
      return unwrap<CommissionLedgerEntry[]>(q);
    },

    /** Reads all agronomist-village assignment rows. */
    async listAgronomistVillageLinkRows(): Promise<{ agronomist_id: string; village_id: string }[]> {
      return unwrap<{ agronomist_id: string; village_id: string }[]>(
        sb.from('agronomist_villages').select('agronomist_id, village_id'),
      );
    },

    /**
     * Reads the denormalised field-activity rows from the `visit_summary` SQL
     * view since a date key. Used by field activity and agronomist reports.
     */
    async listVisitSummaryViewRowsSince(startKey: string): Promise<VisitSummaryView[]> {
      return unwrap<VisitSummaryView[]>(
        sb
          .from('visit_summary')
          .select(
            'report_id, profile_id, full_name, role, village_id, village_name, visit_date, farmers_contacted, new_registrations, orders_generated, product_discussions, feedback, issues, created_at',
          )
          .gte('visit_date', startKey)
          .order('visit_date', { ascending: false }),
      );
    },

    /** Reads minimal query columns created since an ISO timestamp (for resolution counts). */
    async listQueryStatRowsCreatedSince(startIso: string): Promise<Pick<QueryRow, 'id' | 'status' | 'resolved_by' | 'created_at'>[]> {
      return unwrap<Pick<QueryRow, 'id' | 'status' | 'resolved_by' | 'created_at'>[]>(
        sb.from('queries').select('id, status, resolved_by, created_at').gte('created_at', startIso),
      );
    },
  };
}

export type ReportsRepository = ReturnType<typeof createReportsRepository>;
