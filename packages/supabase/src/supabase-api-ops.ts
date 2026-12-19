import {
  COMMISSION_STATUS_LABELS,
  rangeStart,
  toDateKey,
  type AppNotification,
  type Attendance,
  type CommissionLedgerEntry,
  type CommissionRule,
  type CommissionStatus,
  type Consultation,
  type FarmerQuery,
  type ReportRange,
  type StockLedgerRow,
  type VisitReport,
  type VisitSchedule,
} from '@agriconnect/shared';
import type {
  AgriApi,
  AttendanceCheckInInput,
  AttendanceListParams,
  CommissionListParams,
  CommissionRuleInput,
  ConsultationUpdatePatch,
  QueryListParams,
  VisitCompleteInput,
  VisitReportParams,
  VisitScheduleParams,
} from './api-contract';
import type { AgriSupabaseClient } from './supabase-client';
import {
  buildCommissionEntries,
  enrichAttendance,
  enrichConsultations,
  enrichLedger,
  enrichQueries,
  enrichVisitReports,
  enrichVisitSchedules,
  fetchCommissionSummary,
  fetchInventoryRows,
  fetchProfiles,
  indexById,
  inventoryRowSort,
  lower,
  maybe,
  summariseCommission,
  unwrap,
} from './supabase-helpers';

type OpsApi = Pick<AgriApi, 'inventory' | 'commissions' | 'attendance' | 'visits' | 'queries' | 'consultations' | 'notifications'>;

export function createOpsApi(sb: AgriSupabaseClient): OpsApi {
  /* ─────────────────────────── inventory ─────────────────────────── */

  const inventory: OpsApi['inventory'] = {
    async list(params = {}) {
      const search = lower(params.search).trim();
      const rows = inventoryRowSort(await fetchInventoryRows(sb))
        .filter((r) => (params.stockStatus ? r.stock_status === params.stockStatus : true))
        .filter((r) =>
          search ? [r.product_name, r.pack_size, r.brand_name, r.category_name].map(lower).join(' ').includes(search) : true,
        );
      return rows;
    },

    async adjust(input) {
      const inv = await maybe<{ id: string; available_qty: number }>(
        sb.from('inventory').select('id, available_qty').eq('variant_id', input.variantId).maybeSingle(),
      );
      if (!inv) throw new Error('Inventory record not found for this pack');
      const qty = Math.trunc(input.qty);
      if (!Number.isFinite(qty) || qty === 0) throw new Error('Enter a non-zero quantity');
      if (input.type === 'received' && qty < 0) throw new Error('Received quantity must be positive');
      if (input.type === 'damaged' && qty < 0) throw new Error('Damaged quantity must be positive');
      if (!input.note.trim()) throw new Error('A note is required for stock adjustments');
      const delta = input.type === 'adjustment' ? qty : input.type === 'received' ? Math.abs(qty) : -Math.abs(qty);
      const next = inv.available_qty + delta;
      if (next < 0) throw new Error(`Adjustment would make stock negative (available: ${inv.available_qty})`);
      await unwrap(sb.from('inventory').update({ available_qty: next, updated_at: new Date().toISOString() }).eq('id', inv.id));
      await unwrap(
        sb.from('stock_ledger').insert({
          variant_id: input.variantId,
          type: input.type,
          qty: Math.abs(qty),
          order_id: null,
          note: input.note.trim(),
          created_by: input.profileId,
        }),
      );
    },

    async ledger(params = {}): Promise<StockLedgerRow[]> {
      let q = sb.from('stock_ledger').select('*');
      if (params.variantId) q = q.eq('variant_id', params.variantId);
      const rows = await unwrap<Omit<StockLedgerRow, 'product_name' | 'pack_size' | 'variant_label' | 'created_by_name' | 'order_no'>[]>(
        q.order('created_at', { ascending: false }).limit(params.limit ?? 200),
      );
      return enrichLedger(sb, rows);
    },
  };

  /* ─────────────────────────── commissions ─────────────────────────── */

  const commissions: OpsApi['commissions'] = {
    async summaryForProfile(profileId, range: ReportRange = 'yearly') {
      return fetchCommissionSummary(sb, profileId, range);
    },

    async listAll(params: CommissionListParams = {}) {
      let q = sb.from('commission_ledger').select('*');
      if (params.status) q = q.eq('status', params.status);
      if (params.role) q = q.eq('role', params.role);
      if (params.range) q = q.gte('created_at', rangeStart(params.range).toISOString());
      const rows = await unwrap<CommissionLedgerEntry[]>(q.order('created_at', { ascending: false }));
      const enriched = await buildCommissionEntries(sb, rows);
      const search = lower(params.search).trim();
      return search
        ? enriched.filter((e) => [e.profile_name, e.order_no, e.product_name, e.farmer_name].map(lower).join(' ').includes(search))
        : enriched;
    },

    async setStatus(entryId, status: CommissionStatus) {
      await unwrap(sb.rpc('set_commission_status', { p_entry_id: entryId, p_status: status }));
    },

    async listRules() {
      return unwrap<CommissionRule[]>(sb.from('commission_rules').select('*'));
    },

    async saveRule(input: CommissionRuleInput) {
      if (input.rate_value <= 0) throw new Error('Rate must be greater than zero');
      if (input.rate_type === 'percentage' && input.rate_value > 100) throw new Error('Percentage rate cannot exceed 100');
      const payload = {
        role: input.role,
        product_id: input.product_id || null,
        category_id: input.category_id || null,
        rate_type: input.rate_type,
        rate_value: input.rate_value,
        is_active: input.is_active ?? true,
      };
      if (input.id) {
        return unwrap<CommissionRule>(sb.from('commission_rules').update(payload).eq('id', input.id).select('*').single());
      }
      return unwrap<CommissionRule>(sb.from('commission_rules').insert(payload).select('*').single());
    },

    async deleteRule(ruleId) {
      await unwrap(sb.from('commission_rules').delete().eq('id', ruleId));
    },
  };

  void summariseCommission;

  /* ─────────────────────────── attendance ─────────────────────────── */

  const attendance: OpsApi['attendance'] = {
    async getToday(profileId): Promise<Attendance | null> {
      return maybe<Attendance>(sb.from('attendance').select('*').eq('profile_id', profileId).eq('date', toDateKey()).maybeSingle());
    },

    async checkIn(input: AttendanceCheckInInput) {
      return unwrap<Attendance>(
        sb.rpc('mark_attendance_in', {
          p_lat: input.lat ?? null,
          p_lng: input.lng ?? null,
          p_photo_url: input.photoUrl ?? null,
          p_note: input.note ?? null,
          p_profile_id: input.profileId,
          p_date: toDateKey(),
        }),
        'Check-in failed',
      );
    },

    async checkOut(profileId) {
      return unwrap<Attendance>(sb.rpc('mark_attendance_out', { p_profile_id: profileId, p_date: toDateKey() }), 'Check-out failed');
    },

    async list(params: AttendanceListParams = {}) {
      let q = sb.from('attendance').select('*');
      if (params.profileId) q = q.eq('profile_id', params.profileId);
      if (params.from) q = q.gte('date', params.from);
      if (params.to) q = q.lte('date', params.to);
      const rows = await unwrap<Attendance[]>(q.order('date', { ascending: false }).order('check_in_at', { ascending: false }));
      const enriched = await enrichAttendance(sb, rows);
      return params.role ? enriched.filter((a) => a.role === params.role) : enriched;
    },
  };

  /* ─────────────────────────── visits ─────────────────────────── */

  const visits: OpsApi['visits'] = {
    async listSchedules(params: VisitScheduleParams = {}) {
      let q = sb.from('visit_schedules').select('*');
      if (params.profileId) q = q.eq('profile_id', params.profileId);
      if (params.villageIds) q = q.in('village_id', params.villageIds);
      if (params.from) q = q.gte('scheduled_date', params.from);
      if (params.to) q = q.lte('scheduled_date', params.to);
      const rows = await unwrap<VisitSchedule[]>(q.order('scheduled_date', { ascending: true }));
      const enriched = await enrichVisitSchedules(sb, rows);
      const filtered = params.role ? enriched.filter((s) => s.role === params.role) : enriched;
      return filtered
        .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date) || a.profile_name.localeCompare(b.profile_name))
        .slice(0, params.limit ?? 500);
    },

    async complete(input: VisitCompleteInput) {
      const schedule = await maybe<VisitSchedule>(sb.from('visit_schedules').select('*').eq('id', input.scheduleId).maybeSingle());
      if (!schedule) throw new Error('Visit schedule not found');
      if (schedule.status === 'completed') throw new Error('This visit has already been completed');
      if (input.profile.role !== 'admin' && schedule.profile_id !== input.profile.id) throw new Error('This visit is not assigned to you');
      const r = input.report;
      await unwrap(sb.from('visit_schedules').update({ status: 'completed' }).eq('id', schedule.id));
      const role = input.profile.role === 'admin' ? 'agronomist' : input.profile.role;
      const payload = {
        profile_id: schedule.profile_id,
        role,
        village_id: schedule.village_id,
        visit_date: r.visit_date || schedule.scheduled_date,
        farmers_contacted: r.farmers_contacted,
        new_registrations: r.new_registrations,
        orders_generated: r.orders_generated,
        product_discussions: r.product_discussions,
        feedback: r.feedback || null,
        issues: r.issues || null,
        photo_urls: r.photo_urls ?? [],
      };
      const report = await unwrap<VisitReport>(sb.from('visit_reports').insert(payload).select('*').single());
      const [enriched] = await enrichVisitReports(sb, [report]);
      return (
        enriched ?? {
          ...report,
          village_name: 'Unknown village',
          profile_name: input.profile.full_name,
          profile_role: input.profile.role,
        }
      );
    },

    async listReports(params: VisitReportParams = {}) {
      let q = sb.from('visit_reports').select('*');
      if (params.profileId) q = q.eq('profile_id', params.profileId);
      if (params.villageIds) q = q.in('village_id', params.villageIds);
      if (params.range) q = q.gte('visit_date', toDateKey(rangeStart(params.range)));
      const rows = await unwrap<VisitReport[]>(q.order('visit_date', { ascending: false }).order('created_at', { ascending: false }));
      const enriched = await enrichVisitReports(sb, rows);
      const filtered = params.role ? enriched.filter((r) => r.profile_role === params.role) : enriched;
      filtered.sort((a, b) => b.visit_date.localeCompare(a.visit_date) || b.created_at.localeCompare(a.created_at));
      return params.limit ? filtered.slice(0, params.limit) : filtered;
    },

    async generateTimetable(agronomistId, days = 14) {
      const n = await unwrap<number>(
        sb.rpc('generate_visit_timetable', { p_agronomist_id: agronomistId, p_start_date: toDateKey(), p_days: days }),
      );
      return Number(n ?? 0);
    },
  };

  /* ─────────────────────────── queries ─────────────────────────── */

  const queries: OpsApi['queries'] = {
    async list(params: QueryListParams) {
      const search = lower(params.search).trim();
      const rows = await unwrap<FarmerQuery[]>(sb.from('queries').select('*').order('created_at', { ascending: false }));
      const enriched = await enrichQueries(sb, rows);
      return search
        ? enriched.filter((q) => [q.subject, q.description, q.farmer_name, q.village_name].map(lower).join(' ').includes(search))
        : enriched;
    },

    async create(input) {
      const farmer = await maybe<{ id: string; profile_id: string; village_id: string }>(
        sb.from('farmers').select('id, profile_id, village_id').eq('id', input.farmerId).maybeSingle(),
      );
      if (!farmer) throw new Error('Farmer not found');
      if (input.profile.role === 'farmer' && farmer.profile_id !== input.profile.id) {
        throw new Error('You can only raise queries for your own account');
      }
      if (!input.subject.trim() || input.description.trim().length < 10) {
        throw new Error('Please add a subject and describe your problem in at least 10 characters');
      }
      const payload = {
        farmer_id: farmer.id,
        village_id: farmer.village_id,
        subject: input.subject.trim(),
        description: input.description.trim(),
        status: 'open' as const,
      };
      const row = await unwrap<FarmerQuery>(sb.from('queries').insert(payload).select('*').single());
      const [enriched] = await enrichQueries(sb, [row]);
      return (
        enriched ?? {
          ...row,
          farmer_name: input.profile.full_name,
          farmer_phone: input.profile.phone,
          village_name: null,
          resolved_by_name: null,
        }
      );
    },

    async start(queryId, profile) {
      if (profile.role === 'farmer') throw new Error('Farmers cannot update query status');
      const row = await maybe<{ status: FarmerQuery['status'] }>(sb.from('queries').select('status').eq('id', queryId).maybeSingle());
      if (!row) throw new Error('Query not found');
      if (row.status === 'resolved') throw new Error('This query is already resolved');
      if (row.status === 'in_progress') return;
      await unwrap(sb.from('queries').update({ status: 'in_progress' }).eq('id', queryId));
    },

    async resolve(queryId, note, profile) {
      if (profile.role === 'farmer') throw new Error('Farmers cannot update query status');
      await unwrap(sb.rpc('resolve_query', { p_query_id: queryId, p_note: note }));
    },
  };

  /* ─────────────────────────── consultations ─────────────────────────── */

  const consultations: OpsApi['consultations'] = {
    async list(profile) {
      // RLS limits rows to the farmer's own, assigned agronomist, or staff of the farmer's village.
      const rows = await unwrap<Consultation[]>(sb.from('consultations').select('*').order('created_at', { ascending: false }));
      return enrichConsultations(sb, rows);
    },

    async create(input) {
      const farmer = await maybe<{ id: string; profile_id: string }>(sb.from('farmers').select('id, profile_id').eq('id', input.farmerId).maybeSingle());
      if (!farmer) throw new Error('Farmer not found');
      if (input.profile.role === 'farmer' && farmer.profile_id !== input.profile.id) {
        throw new Error('You can only request consultations for your own account');
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.preferredDate)) throw new Error('Please pick a preferred date');
      const payload = {
        farmer_id: farmer.id,
        type: input.type,
        preferred_date: input.preferredDate,
        notes: input.notes.trim() || null,
        status: 'requested' as const,
        assigned_agronomist_id: null,
      };
      const row = await unwrap<Consultation>(sb.from('consultations').insert(payload).select('*').single());
      const [enriched] = await enrichConsultations(sb, [row]);
      if (!enriched) throw new Error('Consultation could not be loaded');
      return enriched;
    },

    async update(consultationId, patch: ConsultationUpdatePatch, profile) {
      if (profile.role !== 'admin' && profile.role !== 'agronomist') {
        throw new Error('Only the branch admin or an agronomist can update consultations');
      }
      const current = await maybe<Consultation>(sb.from('consultations').select('*').eq('id', consultationId).maybeSingle());
      if (!current) throw new Error('Consultation not found');
      if (current.status === 'completed' || current.status === 'cancelled') throw new Error('This consultation is already closed');
      const update: Partial<Consultation> = {};
      if (patch.status) update.status = patch.status;
      if (patch.assignedAgronomistId !== undefined) {
        if (patch.assignedAgronomistId) {
          const agro = await maybe<{ role: string }>(sb.from('profiles').select('role').eq('id', patch.assignedAgronomistId).maybeSingle());
          if (!agro || agro.role !== 'agronomist') throw new Error('Selected user is not an agronomist');
        }
        update.assigned_agronomist_id = patch.assignedAgronomistId;
      }
      if (profile.role === 'agronomist' && update.assigned_agronomist_id === undefined && !current.assigned_agronomist_id && patch.status !== 'cancelled') {
        update.assigned_agronomist_id = profile.id;
      }
      if (patch.preferredDate) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(patch.preferredDate)) throw new Error('Invalid preferred date');
        update.preferred_date = patch.preferredDate;
      }
      if (Object.keys(update).length) {
        await unwrap(sb.from('consultations').update(update).eq('id', consultationId));
      }
    },
  };

  /* ─────────────────────────── notifications ─────────────────────────── */

  const notifications: OpsApi['notifications'] = {
    async list(profileId): Promise<AppNotification[]> {
      return unwrap<AppNotification[]>(
        sb.from('notifications').select('*').eq('profile_id', profileId).order('created_at', { ascending: false }),
      );
    },

    async markRead(profileId, id) {
      let q = sb.from('notifications').update({ is_read: true }).eq('profile_id', profileId);
      if (id) q = q.eq('id', id);
      await unwrap(q);
    },
  };

  void fetchProfiles;
  void indexById;
  void COMMISSION_STATUS_LABELS;

  return { inventory, commissions, attendance, visits, queries, consultations, notifications };
}
