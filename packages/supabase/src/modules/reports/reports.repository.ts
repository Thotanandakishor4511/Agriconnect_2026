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
} from '../../DatabaseTypes';
import type { AgriSupabaseClient } from '../../SupabaseClient';
import { fetchAllRows, fetchInChunks, fetchProfiles, fetchVillages, unwrap } from '../../SupabaseHelpers';

/**
 * Data access for report queries. Each method fetches only the rows (or SQL
 * views) needed by one or more report cases; formatting/aggregation stays in
 * `reports.service.ts`.
 */
export function createReportsRepository(sb: AgriSupabaseClient) {
  return {
    /** Reads all farmers. */
    async listFarmerRows(): Promise<Farmer[]> {
      return fetchAllRows<Farmer>((from, to) => sb.from('farmers').select('*').order('id').range(from, to));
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
      else q = q.order('id');
      return fetchAllRows<Order>((from, to) => q.range(from, to));
    },

    /** Reads the denormalised order report rows from the `order_summary` SQL view. */
    async listOrderSummaryViewRowsSince(startIso: string): Promise<OrderSummaryView[]> {
      return fetchAllRows<OrderSummaryView>((from, to) =>
        sb
          .from('order_summary')
          .select('*')
          .gte('created_at', startIso)
          .order('created_at', { ascending: false })
          .range(from, to),
      );
    },

    /** Reads order line items for the given order ids (empty list when no ids). */
    async listOrderItemRowsByOrderIds(orderIds: string[]): Promise<OrderItem[]> {
      return fetchInChunks(orderIds, (chunk) =>
        unwrap<OrderItem[]>(sb.from('order_items').select('*').in('order_id', chunk)),
      );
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
      else q = q.order('id');
      return fetchAllRows<CommissionLedgerEntry>((from, to) => q.range(from, to));
    },

    /** Reads all agronomist-village assignment rows. */
    async listAgronomistVillageLinkRows(): Promise<{ agronomist_id: string; village_id: string }[]> {
      return fetchAllRows<{ agronomist_id: string; village_id: string }>((from, to) =>
        sb.from('agronomist_villages').select('agronomist_id, village_id').range(from, to),
      );
    },

    /**
     * Reads the denormalised field-activity rows from the `visit_summary` SQL
     * view since a date key. Used by field activity and agronomist reports.
     */
    async listVisitSummaryViewRowsSince(startKey: string): Promise<VisitSummaryView[]> {
      return fetchAllRows<VisitSummaryView>((from, to) =>
        sb
          .from('visit_summary')
          .select(
            'report_id, profile_id, full_name, role, village_id, village_name, visit_date, farmers_contacted, new_registrations, orders_generated, product_discussions, feedback, issues, created_at',
          )
          .gte('visit_date', startKey)
          .order('visit_date', { ascending: false })
          .range(from, to),
      );
    },

    /** Reads minimal query columns created since an ISO timestamp (for resolution counts). */
    async listQueryStatRowsCreatedSince(startIso: string): Promise<Pick<QueryRow, 'id' | 'status' | 'resolved_by' | 'created_at'>[]> {
      return fetchAllRows<Pick<QueryRow, 'id' | 'status' | 'resolved_by' | 'created_at'>>((from, to) =>
        sb.from('queries').select('id, status, resolved_by, created_at').gte('created_at', startIso).order('id').range(from, to),
      );
    },
  };
}

export type ReportsRepository = ReturnType<typeof createReportsRepository>;
