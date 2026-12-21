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
import type { AgriSupabaseClient } from '../../supabase-client';
import { fetchProfiles, fetchVillages, maybe, unwrap } from '../../supabase-helpers';

/**
 * Data access for the four role dashboards (farmer, channel partner,
 * agronomist, admin). All reads needed to assemble dashboard summaries live here.
 */
export function createDashboardRepository(sb: AgriSupabaseClient) {
  return {
    /** Loads the farmer row linked to a profile id. */
    async getFarmerByProfile(profileId: string): Promise<Farmer | null> {
      return maybe<Farmer>(sb.from('farmers').select('*').eq('profile_id', profileId).maybeSingle());
    },

    /** Lists a farmer's orders newest first. */
    async listOrdersByFarmer(farmerId: string): Promise<Order[]> {
      return unwrap<Order[]>(sb.from('orders').select('*').eq('farmer_id', farmerId).order('created_at', { ascending: false }));
    },

    /** Returns ids of a farmer's queries that are not resolved yet. */
    async listUnresolvedQueryIdsByFarmer(farmerId: string): Promise<{ id: string }[]> {
      return unwrap<{ id: string }[]>(sb.from('queries').select('id').eq('farmer_id', farmerId).neq('status', 'resolved'));
    },

    /** Lists requested/scheduled consultations for a farmer. */
    async listActiveConsultationsByFarmer(farmerId: string): Promise<Consultation[]> {
      return unwrap<Consultation[]>(
        sb.from('consultations').select('*').eq('farmer_id', farmerId).in('status', ['requested', 'scheduled']),
      );
    },

    /** Lists upcoming planned visits for a village, soonest first. */
    async listPlannedSchedulesForVillage(villageId: string, fromDate: string, limit: number): Promise<VisitSchedule[]> {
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
    async listUnreadNotificationIds(profileId: string): Promise<{ id: string }[]> {
      return unwrap<{ id: string }[]>(
        sb.from('notifications').select('id').eq('profile_id', profileId).eq('is_read', false),
      );
    },

    /** Reads all villages ordered by name. */
    async listVillages() {
      return fetchVillages(sb);
    },

    /** Lists farmers assigned to one channel partner. */
    async listFarmersByChannelPartner(profileId: string): Promise<Farmer[]> {
      return unwrap<Farmer[]>(sb.from('farmers').select('*').eq('channel_partner_id', profileId));
    },

    /** Lists orders belonging to one channel partner. */
    async listOrdersByChannelPartner(profileId: string): Promise<Order[]> {
      return unwrap<Order[]>(sb.from('orders').select('*').eq('channel_partner_id', profileId));
    },

    /** Reads all profiles. */
    async listProfiles(): Promise<Profile[]> {
      return fetchProfiles(sb);
    },

    /** Reads id + name of every crop (used for crop-wise counts). */
    async listCropNames(): Promise<{ id: string; name: string }[]> {
      return unwrap<{ id: string; name: string }[]>(sb.from('crops').select('id, name'));
    },

    /** Reads all farmer crop mappings. */
    async listFarmerCrops(): Promise<FarmerCrop[]> {
      return unwrap<FarmerCrop[]>(sb.from('farmer_crops').select('*'));
    },

    /** Loads one profile's attendance row for a date; null when not marked. */
    async getAttendance(profileId: string, date: string): Promise<Attendance | null> {
      return maybe<Attendance>(sb.from('attendance').select('*').eq('profile_id', profileId).eq('date', date).maybeSingle());
    },

    /** Returns the village ids supervised by one agronomist. */
    async listAgronomistVillageIds(agronomistId: string): Promise<string[]> {
      const rows = await unwrap<{ village_id: string }[]>(
        sb.from('agronomist_villages').select('village_id').eq('agronomist_id', agronomistId),
      );
      return rows.map((r) => r.village_id);
    },

    /** Lists every farmer row. */
    async listAllFarmers(): Promise<Farmer[]> {
      return unwrap<Farmer[]>(sb.from('farmers').select('*'));
    },

    /** Lists every order newest first (admin dashboard). */
    async listAllOrders(): Promise<Order[]> {
      return unwrap<Order[]>(sb.from('orders').select('*').order('created_at', { ascending: false }));
    },

    /** Lists a profile's visit schedules soonest first. */
    async listSchedulesByProfile(profileId: string): Promise<VisitSchedule[]> {
      return unwrap<VisitSchedule[]>(
        sb.from('visit_schedules').select('*').eq('profile_id', profileId).order('scheduled_date', { ascending: true }),
      );
    },

    /** Lists all queries not yet resolved, newest first. */
    async listOpenQueries(): Promise<FarmerQuery[]> {
      return unwrap<FarmerQuery[]>(
        sb.from('queries').select('*').neq('status', 'resolved').order('created_at', { ascending: false }),
      );
    },

    /** Lists visit schedules for one date. */
    async listSchedulesByDate(date: string): Promise<VisitSchedule[]> {
      return unwrap<VisitSchedule[]>(sb.from('visit_schedules').select('*').eq('scheduled_date', date));
    },

    /** Lists all order line items. */
    async listOrderItems(): Promise<OrderItem[]> {
      return unwrap<OrderItem[]>(sb.from('order_items').select('*'));
    },

    /** Lists all product variants. */
    async listProductVariants(): Promise<ProductVariant[]> {
      return unwrap<ProductVariant[]>(sb.from('product_variants').select('*'));
    },

    /** Lists all products. */
    async listProducts(): Promise<Product[]> {
      return unwrap<Product[]>(sb.from('products').select('*'));
    },

    /** Reads id + name of all product categories. */
    async listCategories(): Promise<{ id: string; name: string }[]> {
      return unwrap<{ id: string; name: string }[]>(sb.from('categories').select('id, name'));
    },

    /** Reads every commission ledger row. */
    async listCommissionLedger(): Promise<CommissionLedgerEntry[]> {
      return unwrap<CommissionLedgerEntry[]>(sb.from('commission_ledger').select('*'));
    },

    /** Lists requested/scheduled consultations ordered by preferred date. */
    async listPendingConsultations(): Promise<Consultation[]> {
      return unwrap<Consultation[]>(
        sb.from('consultations').select('*').in('status', ['requested', 'scheduled']).order('preferred_date', { ascending: true }),
      );
    },

    /** Returns profile ids of staff who checked in on a date. */
    async listAttendanceProfileIds(date: string): Promise<{ profile_id: string }[]> {
      return unwrap<{ profile_id: string }[]>(
        sb.from('attendance').select('profile_id').eq('date', date).not('check_in_at', 'is', null),
      );
    },
  };
}

export type DashboardRepository = ReturnType<typeof createDashboardRepository>;
