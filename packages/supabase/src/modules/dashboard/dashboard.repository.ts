import type {
  Attendance,
  CommissionLedgerEntry,
  Consultation,
  Farmer,
  FarmerCrop,
  FarmerQuery,
  Order,
  OrderItem,
  Product,
  ProductVariant,
  Profile,
  VisitSchedule,
} from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../SupabaseClient';
import { fetchAllRows, fetchInChunks, fetchProfiles, fetchProfilesByIds, fetchVillages, maybe, unwrap } from '../../SupabaseHelpers';

export interface AdminDashboardSummaryRpcResult {
  kpis: {
    total_farmers: number;
    active_farmers: number;
    total_orders: number;
    orders_this_month: number;
    revenue_total: number;
    revenue_this_month: number;
    pending_orders: number;
    cod_pending_amount: number;
    low_stock_count: number;
    out_of_stock_count: number;
    open_queries: number;
    total_commission_paid: number;
    pending_commission: number;
    active_channel_partners: number;
    active_agronomists: number;
    villages_covered: number;
  };
  orders_by_status: { status: Order['status']; count: number }[];
  sales_by_month: { month: string; orders: number; sales: number }[];
  sales_by_category: { category: string; sales: number }[];
  sales_by_source: { source: Order['source']; count: number; sales: number }[];
  top_products: { product_name: string; qty: number; sales: number }[];
  today_attendance: { checked_in: number; total_staff: number };
}

/**
 * Data access for the four role dashboards (farmer, channel partner,
 * agronomist, admin). All reads needed to assemble dashboard summaries live here.
 */
export function createDashboardRepository(sb: AgriSupabaseClient) {
  return {
    /** Loads the farmer row linked to a profile id. */
    async findFarmerByProfileId(profileId: string): Promise<Farmer | null> {
      return maybe<Farmer>(sb.from('farmers').select('*').eq('profile_id', profileId).maybeSingle());
    },

    /** Lists a farmer's orders newest first. */
    async listOrdersByFarmerId(farmerId: string): Promise<Order[]> {
      return fetchAllRows<Order>((from, to) =>
        sb.from('orders').select('*').eq('farmer_id', farmerId).order('created_at', { ascending: false }).range(from, to),
      );
    },

    /** Returns ids of a farmer's queries that are not resolved yet. */
    async listUnresolvedQueryIdsByFarmerId(farmerId: string): Promise<{ id: string }[]> {
      return unwrap<{ id: string }[]>(sb.from('queries').select('id').eq('farmer_id', farmerId).neq('status', 'resolved'));
    },

    /** Lists requested/scheduled consultations for a farmer. */
    async listActiveConsultationsByFarmerId(farmerId: string): Promise<Consultation[]> {
      return unwrap<Consultation[]>(
        sb.from('consultations').select('*').eq('farmer_id', farmerId).in('status', ['requested', 'scheduled']),
      );
    },

    /** Lists upcoming planned visits for a village, soonest first. */
    async listPlannedVisitSchedulesForVillageId(villageId: string, fromDate: string, limit: number): Promise<VisitSchedule[]> {
      return unwrap<VisitSchedule[]>(
        sb.from('visit_schedules')
          .select('*')
          .eq('village_id', villageId)
          .eq('status', 'planned')
          .gte('scheduled_date', fromDate)
          .order('scheduled_date', { ascending: true })
          .limit(limit),
      );
    },

    /** Returns ids of unread notifications for a profile. */
    async listUnreadNotificationIdsByProfileId(profileId: string): Promise<{ id: string }[]> {
      return unwrap<{ id: string }[]>(
        sb.from('notifications').select('id').eq('profile_id', profileId).eq('is_read', false),
      );
    },

    /** Reads all villages ordered by name. */
    async listVillageRows() {
      return fetchVillages(sb);
    },

    /** Lists farmers assigned to one channel partner. */
    async listFarmersByChannelPartnerId(profileId: string): Promise<Farmer[]> {
      return fetchAllRows<Farmer>((from, to) =>
        sb.from('farmers').select('*').eq('channel_partner_id', profileId).order('id').range(from, to),
      );
    },

    /** Lists orders belonging to one channel partner. */
    async listOrdersByChannelPartnerId(profileId: string): Promise<Order[]> {
      return fetchAllRows<Order>((from, to) =>
        sb.from('orders').select('*').eq('channel_partner_id', profileId).order('created_at', { ascending: false }).range(from, to),
      );
    },

    /** Reads all profiles (fallback only). */
    async listProfileRows(): Promise<Profile[]> {
      return fetchProfiles(sb);
    },

    /** Reads only the specified profiles by id. */
    async listProfileRowsByIds(ids: (string | null | undefined)[]): Promise<Profile[]> {
      return fetchProfilesByIds(sb, ids);
    },

    /** Reads id + name of every crop (used for crop-wise counts). */
    async listCropIdNameRows(): Promise<{ id: string; name: string }[]> {
      return unwrap<{ id: string; name: string }[]>(sb.from('crops').select('id, name'));
    },

    /** Reads farmer crop mappings scoped to specific farmers and season/year. */
    async listFarmerCropRowsForFarmersAndSeason(
      farmerIds: string[],
      season: FarmerCrop['season'],
      year: number,
    ): Promise<FarmerCrop[]> {
      return fetchInChunks(farmerIds, (chunk) =>
        unwrap<FarmerCrop[]>(
          sb.from('farmer_crops').select('*').in('farmer_id', chunk).eq('season', season).eq('year', year),
        ),
      );
    },

    /** Reads active farmers belonging to specific villages (scoped for agronomist dashboard). */
    async listFarmersByVillageIds(villageIds: string[]): Promise<Farmer[]> {
      return fetchInChunks(villageIds, (chunk) =>
        fetchAllRows<Farmer>((from, to) =>
          sb.from('farmers').select('*').in('village_id', chunk).order('id').range(from, to),
        ),
      );
    },

    /** Reads orders belonging to specific villages (scoped for agronomist dashboard). */
    async listOrdersByVillageIds(villageIds: string[]): Promise<Order[]> {
      return fetchInChunks(villageIds, (chunk) =>
        fetchAllRows<Order>((from, to) =>
          sb.from('orders').select('*').in('village_id', chunk).order('created_at', { ascending: false }).range(from, to),
        ),
      );
    },

    /** Loads one profile's attendance row for a date; null when not marked. */
    async findAttendanceByProfileIdAndDate(profileId: string, date: string): Promise<Attendance | null> {
      return maybe<Attendance>(sb.from('attendance').select('*').eq('profile_id', profileId).eq('date', date).maybeSingle());
    },

    /** Returns the village ids supervised by one agronomist. */
    async listVillageIdsByAgronomistId(agronomistId: string): Promise<string[]> {
      const rows = await unwrap<{ village_id: string }[]>(
        sb.from('agronomist_villages').select('village_id').eq('agronomist_id', agronomistId),
      );
      return rows.map((r) => r.village_id);
    },

    /** Lists every farmer row (fallback when admin summary RPC is unavailable). */
    async listFarmerRows(): Promise<Farmer[]> {
      return fetchAllRows<Farmer>((from, to) => sb.from('farmers').select('*').order('id').range(from, to));
    },

    /** Lists orders newest first (optional limit for recent-orders panel). */
    async listOrderRows(limit?: number): Promise<Order[]> {
      const q = sb.from('orders').select('*').order('created_at', { ascending: false });
      if (limit && limit > 0) return unwrap<Order[]>(q.limit(limit));
      return fetchAllRows<Order>((from, to) => q.range(from, to));
    },

    /** Calls the Postgres-aggregated admin dashboard RPC if deployed. */
    async getAdminDashboardSummaryViaRpc(): Promise<AdminDashboardSummaryRpcResult | null> {
      const res = await sb.rpc('get_admin_dashboard_summary');
      if (res.error) {
        const msg = (res.error.message ?? '').toLowerCase();
        if (msg.includes('could not find the function') || msg.includes('does not exist') || msg.includes('pgrst202')) {
          return null;
        }
        throw new Error(res.error.message);
      }
      return (res.data as unknown as AdminDashboardSummaryRpcResult) ?? null;
    },

    /** Lists a profile's visit schedules soonest first. */
    async listVisitSchedulesByProfileId(profileId: string): Promise<VisitSchedule[]> {
      return fetchAllRows<VisitSchedule>((from, to) =>
        sb.from('visit_schedules').select('*').eq('profile_id', profileId).order('scheduled_date', { ascending: true }).range(from, to),
      );
    },

    /** Lists queries not yet resolved, newest first (optional limit). */
    async listOpenQueryRows(limit?: number): Promise<FarmerQuery[]> {
      const q = sb.from('queries').select('*').neq('status', 'resolved').order('created_at', { ascending: false });
      if (limit && limit > 0) return unwrap<FarmerQuery[]>(q.limit(limit));
      return fetchAllRows<FarmerQuery>((from, to) => q.range(from, to));
    },

    /** Lists visit schedules for one date. */
    async listVisitSchedulesByDate(date: string): Promise<VisitSchedule[]> {
      return unwrap<VisitSchedule[]>(sb.from('visit_schedules').select('*').eq('scheduled_date', date));
    },

    /** Lists all order line items (fallback only). */
    async listOrderItemRows(): Promise<OrderItem[]> {
      return fetchAllRows<OrderItem>((from, to) => sb.from('order_items').select('*').order('id').range(from, to));
    },

    /** Lists all product variants. */
    async listProductVariantRows(): Promise<ProductVariant[]> {
      return unwrap<ProductVariant[]>(sb.from('product_variants').select('*'));
    },

    /** Lists all products. */
    async listProductRows(): Promise<Product[]> {
      return unwrap<Product[]>(sb.from('products').select('*'));
    },

    /** Reads id + name of all product categories. */
    async listCategoryRows(): Promise<{ id: string; name: string }[]> {
      return unwrap<{ id: string; name: string }[]>(sb.from('categories').select('id, name'));
    },

    /** Reads every commission ledger row (fallback only). */
    async listCommissionLedgerRows(): Promise<CommissionLedgerEntry[]> {
      return fetchAllRows<CommissionLedgerEntry>((from, to) =>
        sb.from('commission_ledger').select('*').order('id').range(from, to),
      );
    },

    /** Lists requested/scheduled consultations ordered by preferred date (optional limit). */
    async listPendingConsultationRows(limit?: number): Promise<Consultation[]> {
      const q = sb
        .from('consultations')
        .select('*')
        .in('status', ['requested', 'scheduled'])
        .order('preferred_date', { ascending: true });
      if (limit && limit > 0) return unwrap<Consultation[]>(q.limit(limit));
      return fetchAllRows<Consultation>((from, to) => q.range(from, to));
    },

    /** Returns profile ids of staff who checked in on a date. */
    async listCheckedInAttendanceProfileIdsByDate(date: string): Promise<{ profile_id: string }[]> {
      return unwrap<{ profile_id: string }[]>(
        sb.from('attendance').select('profile_id').eq('date', date).not('check_in_at', 'is', null),
      );
    },
  };
}

export type DashboardRepository = ReturnType<typeof createDashboardRepository>;
