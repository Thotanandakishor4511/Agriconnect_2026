import {
  ACTIVE_ORDER_STATUSES,
  CONSULTATION_STATUS_LABELS,
  ORDER_SOURCES,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  ROLE_LABELS,
  addDays,
  currentSeasonLabel,
  daysBetween,
  formatCurrency,
  getCurrentSeason,
  isCurrentSeason,
  monthShort,
  rangeStart,
  round2,
  seasonStart,
  stockStatusFor,
  toDateKey,
  type AdminDashboardData,
  type AgronomistDashboardData,
  type Attendance,
  type AttendanceRow,
  type Consultation,
  type ConsultationRow,
  type ConsultationStatus,
  type ConsultationType,
  type CpDashboardData,
  type CpFarmerInsight,
  type FarmerDashboardData,
  type FarmerQuery,
  type MonthlyPoint,
  type Order,
  type OrderWithRelations,
  type Profile,
  type QueryRow,
  type ReportRange,
  type VisitReportRow,
  type VisitReportValues,
  type VisitSchedule,
  type VisitScheduleRow,
} from '@agriconnect/shared';
import type {
  AttendanceCheckInInput,
  AttendanceListParams,
  ConsultationUpdatePatch,
  QueryListParams,
  VisitCompleteInput,
  VisitReportParams,
  VisitScheduleParams,
} from './api-contract';
import { ApiError, SALES_STATUSES, isPurchaseStatus, isSaleStatus } from './demo-core';
import { DemoOrders } from './demo-orders';

const lower = (v: string | null | undefined) => (v ?? '').toLowerCase();

/** Field operations, engagement and dashboards. */
export class DemoOps extends DemoOrders {
  /* ─────────────────────────── attendance ─────────────────────────── */

  getTodayAttendance(profileId: string): Attendance | null {
    const today = this.today();
    return this.db.attendance.find((a) => a.profile_id === profileId && a.date === today) ?? null;
  }

  checkIn(input: AttendanceCheckInInput): Attendance {
    const profile = this.requireProfile(input.profileId);
    if (this.getTodayAttendance(profile.id)) throw new ApiError('You have already checked in today');
    const at = this.nowIso();
    const entry: Attendance = {
      id: this.id('att'),
      profile_id: profile.id,
      date: this.today(),
      check_in_at: at,
      check_out_at: null,
      check_in_lat: input.lat ?? null,
      check_in_lng: input.lng ?? null,
      check_in_photo_url: input.photoUrl ?? null,
      note: input.note?.trim() || null,
    };
    this.db.attendance.push(entry);
    this.notify(profile.id, 'Attendance checked in', `Your attendance has been recorded. Have a productive day in the field!`, 'attendance', at);
    return entry;
  }

  checkOut(profileId: string): Attendance {
    const entry = this.getTodayAttendance(profileId);
    if (!entry) throw new ApiError('Please check in before checking out');
    if (entry.check_out_at) throw new ApiError('You have already checked out today');
    entry.check_out_at = this.nowIso();
    this.notify(profileId, 'Attendance checked out', 'Your check-out time has been recorded. Thank you for your field work today.', 'attendance', entry.check_out_at);
    return entry;
  }

  listAttendance(params: AttendanceListParams = {}): AttendanceRow[] {
    return this.db.attendance
      .filter((a) => (params.profileId ? a.profile_id === params.profileId : true))
      .filter((a) => (params.from ? a.date >= params.from : true))
      .filter((a) => (params.to ? a.date <= params.to : true))
      .map((a) => {
        const profile = this.profileById(a.profile_id);
        return {
          ...a,
          profile_name: profile?.full_name ?? 'Unknown',
          role: profile?.role ?? 'channel_partner',
        };
      })
      .filter((a) => (params.role ? a.role === params.role : true))
      .sort((a, b) => b.date.localeCompare(a.date) || (b.check_in_at ?? '').localeCompare(a.check_in_at ?? ''));
  }

  /* ─────────────────────────── visits ─────────────────────────── */

  protected toVisitScheduleRow(s: VisitSchedule): VisitScheduleRow {
    const profile = this.profileById(s.profile_id);
    return {
      ...s,
      village: this.villageById(s.village_id) ?? null,
      profile_name: profile?.full_name ?? 'Unknown',
      role: profile?.role ?? 'agronomist',
      has_report: this.db.visitReports.some(
        (r) => r.profile_id === s.profile_id && r.village_id === s.village_id && r.visit_date === s.scheduled_date,
      ),
    };
  }

  listVisitSchedules(params: VisitScheduleParams = {}): VisitScheduleRow[] {
    return this.db.visitSchedules
      .filter((s) => (params.profileId ? s.profile_id === params.profileId : true))
      .filter((s) => (params.villageIds ? params.villageIds.includes(s.village_id) : true))
      .filter((s) => (params.from ? s.scheduled_date >= params.from : true))
      .filter((s) => (params.to ? s.scheduled_date <= params.to : true))
      .map((s) => this.toVisitScheduleRow(s))
      .filter((s) => (params.role ? s.role === params.role : true))
      .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date) || a.profile_name.localeCompare(b.profile_name))
      .slice(0, params.limit ?? 500);
  }

  completeVisit(input: VisitCompleteInput): VisitReportRow {
    const schedule = this.db.visitSchedules.find((s) => s.id === input.scheduleId);
    if (!schedule) throw new ApiError('Visit schedule not found');
    if (schedule.status === 'completed') throw new ApiError('This visit has already been completed');
    if (input.profile.role !== 'admin' && schedule.profile_id !== input.profile.id) {
      throw new ApiError('This visit is not assigned to you');
    }
    const village = this.villageById(schedule.village_id);
    if (!village) throw new ApiError('Village not found for this visit');
    const r = input.report;
    const at = this.nowIso();
    schedule.status = 'completed';
    const report: VisitReportRow = {
      id: this.id('vr'),
      profile_id: schedule.profile_id,
      role: input.profile.role === 'admin' ? 'agronomist' : input.profile.role,
      village_id: schedule.village_id,
      visit_date: r.visit_date || schedule.scheduled_date,
      farmers_contacted: r.farmers_contacted,
      new_registrations: r.new_registrations,
      orders_generated: r.orders_generated,
      product_discussions: r.product_discussions,
      feedback: r.feedback || null,
      issues: r.issues || null,
      photo_urls: r.photo_urls ?? [],
      created_at: at,
      village_name: village.name,
      profile_name: this.profileById(schedule.profile_id)?.full_name ?? input.profile.full_name,
      profile_role: input.profile.role,
    };
    this.db.visitReports.push(report);
    this.notify(schedule.profile_id, 'Visit report submitted', `Your visit report for ${village.name} has been recorded (${r.farmers_contacted} farmers contacted).`, 'visit', at);
    for (const adminId of this.adminIds()) {
      this.notify(adminId, 'Visit report submitted', `${input.profile.full_name} submitted a visit report for ${village.name}.`, 'visit', at);
    }
    return report;
  }

  listVisitReports(params: VisitReportParams = {}): VisitReportRow[] {
    const startKey = params.range ? toDateKey(rangeStart(params.range)) : null;
    const rows = this.db.visitReports
      .filter((r) => (params.profileId ? r.profile_id === params.profileId : true))
      .filter((r) => (params.villageIds ? params.villageIds.includes(r.village_id) : true))
      .filter((r) => (startKey ? r.visit_date >= startKey : true))
      .map((r) => {
        const profile = this.profileById(r.profile_id);
        return {
          ...r,
          village_name: this.villageById(r.village_id)?.name ?? 'Unknown village',
          profile_name: profile?.full_name ?? 'Unknown',
          profile_role: profile?.role ?? r.role,
        };
      })
      .filter((r) => (params.role ? r.profile_role === params.role : true))
      .sort((a, b) => b.visit_date.localeCompare(a.visit_date) || b.created_at.localeCompare(a.created_at));
    return params.limit ? rows.slice(0, params.limit) : rows;
  }

  /** Creates a day-by-day rotation through the agronomist's villages (default next 14 days). */
  generateTimetable(agronomistId: string, days = 14): number {
    const villages = this.agroVillages(agronomistId);
    if (!villages.length) return 0;
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    let created = 0;
    for (let i = 0; i < days; i += 1) {
      const date = toDateKey(addDays(start, i));
      const villageId = villages[i % villages.length];
      const existingForDay = this.db.visitSchedules.some((s) => s.profile_id === agronomistId && s.scheduled_date === date);
      if (existingForDay) continue;
      this.db.visitSchedules.push({ id: this.id('vs'), profile_id: agronomistId, village_id: villageId, scheduled_date: date, status: 'planned' });
      created += 1;
    }
    return created;
  }

  /* ─────────────────────────── queries ─────────────────────────── */

  protected toQueryRow(q: FarmerQuery): QueryRow {
    const farmer = this.db.farmers.find((f) => f.id === q.farmer_id);
    const profile = this.profileById(farmer?.profile_id);
    return {
      ...q,
      farmer_name: profile?.full_name ?? 'Unknown farmer',
      farmer_phone: profile?.phone ?? '',
      village_name: this.villageById(q.village_id)?.name ?? null,
      resolved_by_name: this.profileById(q.resolved_by)?.full_name ?? null,
    };
  }

  /** Returns the village ids a staff member can resolve queries for, or null for unrestricted (admin). */
  protected staffVillages(profile: Profile): string[] | null {
    if (profile.role === 'admin') return null;
    if (profile.role === 'channel_partner') return this.cpVillages(profile.id);
    if (profile.role === 'agronomist') return this.agroVillages(profile.id);
    return [];
  }

  listQueries(params: QueryListParams): QueryRow[] {
    const { profile } = params;
    const search = lower(params.search).trim();
    const farmer = profile.role === 'farmer' ? this.farmerByProfile(profile.id) : undefined;
    const villages = this.staffVillages(profile);
    return this.db.queries
      .filter((q) => (profile.role === 'farmer' ? q.farmer_id === farmer?.id : true))
      .filter((q) => (villages ? (q.village_id ? villages.includes(q.village_id) : false) : true))
      .map((q) => this.toQueryRow(q))
      .filter((q) => (search ? [q.subject, q.description, q.farmer_name, q.village_name].map(lower).join(' ').includes(search) : true))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  createQuery(input: { farmerId: string; subject: string; description: string; profile: Profile }): QueryRow {
    const farmer = this.farmerById(input.farmerId);
    if (input.profile.role === 'farmer' && farmer.profile_id !== input.profile.id) {
      throw new ApiError('You can only raise queries for your own account');
    }
    if (!input.subject.trim() || input.description.trim().length < 10) {
      throw new ApiError('Please add a subject and describe your problem in at least 10 characters');
    }
    const at = this.nowIso();
    const query: FarmerQuery = {
      id: this.id('q'),
      farmer_id: farmer.id,
      village_id: farmer.village_id,
      subject: input.subject.trim(),
      description: input.description.trim(),
      status: 'open',
      resolution_note: null,
      resolved_by: null,
      created_at: at,
    };
    this.db.queries.push(query);
    const row = this.toQueryRow(query);
    const body = `${row.farmer_name} (${row.village_name ?? 'Unknown village'}): ${row.subject}`;
    const cpId = this.cpOfVillage(farmer.village_id);
    const agroId = this.agroOfVillage(farmer.village_id);
    if (cpId && cpId !== input.profile.id) this.notify(cpId, 'New farmer query', body, 'query', at);
    if (agroId && agroId !== input.profile.id) this.notify(agroId, 'New query in your village', body, 'query', at);
    for (const adminId of this.adminIds()) {
      if (adminId !== input.profile.id) this.notify(adminId, 'New query raised', body, 'query', at);
    }
    return row;
  }

  protected assertCanResolve(query: FarmerQuery, profile: Profile): void {
    if (profile.role === 'farmer') throw new ApiError('Farmers cannot update query status');
    if (profile.role === 'admin') return;
    const villages = this.staffVillages(profile) ?? [];
    if (!query.village_id || !villages.includes(query.village_id)) {
      throw new ApiError('This query is outside your assigned villages');
    }
  }

  startQuery(queryId: string, profile: Profile): void {
    const query = this.db.queries.find((q) => q.id === queryId);
    if (!query) throw new ApiError('Query not found');
    this.assertCanResolve(query, profile);
    if (query.status === 'resolved') throw new ApiError('This query is already resolved');
    if (query.status === 'in_progress') return;
    query.status = 'in_progress';
    const farmer = this.db.farmers.find((f) => f.id === query.farmer_id);
    if (farmer) this.notify(farmer.profile_id, 'Query is being reviewed', `${profile.full_name} is looking into your query: "${query.subject}".`, 'query');
  }

  resolveQuery(queryId: string, note: string, profile: Profile): void {
    const query = this.db.queries.find((q) => q.id === queryId);
    if (!query) throw new ApiError('Query not found');
    this.assertCanResolve(query, profile);
    if (query.status === 'resolved') throw new ApiError('This query is already resolved');
    if (note.trim().length < 5) throw new ApiError('Please add a resolution note (at least 5 characters)');
    query.status = 'resolved';
    query.resolution_note = note.trim();
    query.resolved_by = profile.id;
    const farmer = this.db.farmers.find((f) => f.id === query.farmer_id);
    if (farmer) {
      this.notify(farmer.profile_id, 'Query resolved', `Your query "${query.subject}" was resolved by ${profile.full_name}: ${note.trim()}`, 'query');
    }
  }

  /* ─────────────────────────── consultations ─────────────────────────── */

  protected toConsultationRow(c: Consultation): ConsultationRow {
    const farmer = this.db.farmers.find((f) => f.id === c.farmer_id);
    const profile = this.profileById(farmer?.profile_id);
    return {
      ...c,
      farmer_name: profile?.full_name ?? 'Unknown farmer',
      farmer_phone: profile?.phone ?? '',
      village_name: this.villageById(farmer?.village_id)?.name ?? null,
      assigned_agronomist_name: this.profileById(c.assigned_agronomist_id)?.full_name ?? null,
    };
  }

  listConsultations(profile: Profile): ConsultationRow[] {
    const farmer = profile.role === 'farmer' ? this.farmerByProfile(profile.id) : undefined;
    const villages = this.staffVillages(profile);
    return this.db.consultations
      .filter((c) => {
        if (profile.role === 'farmer') return c.farmer_id === farmer?.id;
        if (profile.role === 'agronomist') {
          const f = this.db.farmers.find((x) => x.id === c.farmer_id);
          return c.assigned_agronomist_id === profile.id || (f ? this.agroVillages(profile.id).includes(f.village_id) : false);
        }
        if (profile.role === 'channel_partner') {
          const f = this.db.farmers.find((x) => x.id === c.farmer_id);
          return villages ? (f ? villages.includes(f.village_id) : false) : true;
        }
        return true;
      })
      .map((c) => this.toConsultationRow(c))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  createConsultation(input: { farmerId: string; type: ConsultationType; preferredDate: string; notes: string; profile: Profile }): ConsultationRow {
    const farmer = this.farmerById(input.farmerId);
    if (input.profile.role === 'farmer' && farmer.profile_id !== input.profile.id) {
      throw new ApiError('You can only request consultations for your own account');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.preferredDate)) throw new ApiError('Please pick a preferred date');
    const at = this.nowIso();
    const consultation: Consultation = {
      id: this.id('cn'),
      farmer_id: farmer.id,
      type: input.type,
      preferred_date: input.preferredDate,
      notes: input.notes.trim() || null,
      status: 'requested',
      assigned_agronomist_id: null,
      created_at: at,
    };
    this.db.consultations.push(consultation);
    const row = this.toConsultationRow(consultation);
    const body = `${row.farmer_name} (${row.village_name ?? 'Unknown village'}) requested a ${input.type === 'call' ? 'expert call' : 'field visit'} on ${input.preferredDate}.`;
    for (const adminId of this.adminIds()) this.notify(adminId, 'New consultation requested', body, 'consultation', at);
    const agroId = this.agroOfVillage(farmer.village_id);
    if (agroId && agroId !== input.profile.id) this.notify(agroId, 'New consultation request', body, 'consultation', at);
    return row;
  }

  updateConsultation(consultationId: string, patch: ConsultationUpdatePatch, profile: Profile): void {
    const c = this.db.consultations.find((x) => x.id === consultationId);
    if (!c) throw new ApiError('Consultation not found');
    const farmer = this.db.farmers.find((f) => f.id === c.farmer_id);
    if (profile.role !== 'admin') {
      if (profile.role !== 'agronomist') throw new ApiError('Only the branch admin or an agronomist can update consultations');
      const inVillage = farmer ? this.agroVillages(profile.id).includes(farmer.village_id) : false;
      if (!inVillage && c.assigned_agronomist_id !== profile.id) throw new ApiError('This consultation is outside your assigned villages');
    }
    const prevStatus = c.status;
    const prevAgro = c.assigned_agronomist_id;
    if (patch.status) {
      if (prevStatus === 'completed' || prevStatus === 'cancelled') throw new ApiError('This consultation is already closed');
      c.status = patch.status;
    }
    if (patch.assignedAgronomistId !== undefined) {
      if (patch.assignedAgronomistId) {
        const agro = this.profileById(patch.assignedAgronomistId);
        if (!agro || agro.role !== 'agronomist') throw new ApiError('Selected user is not an agronomist');
      }
      c.assigned_agronomist_id = patch.assignedAgronomistId;
    }
    if (profile.role === 'agronomist' && !c.assigned_agronomist_id && c.status !== 'cancelled') {
      c.assigned_agronomist_id = profile.id;
    }
    if (patch.preferredDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(patch.preferredDate)) throw new ApiError('Invalid preferred date');
      c.preferred_date = patch.preferredDate;
    }
    if (farmer) {
      if (c.status !== prevStatus) {
        this.notify(farmer.profile_id, `Consultation ${CONSULTATION_STATUS_LABELS[c.status].toLowerCase()}`,
          `Your ${c.type === 'call' ? 'expert call' : 'field visit'} request is now "${CONSULTATION_STATUS_LABELS[c.status]}"${c.assigned_agronomist_id ? ` with ${this.profileById(c.assigned_agronomist_id)?.full_name}` : ''}.`, 'consultation');
      } else if (c.assigned_agronomist_id && c.assigned_agronomist_id !== prevAgro) {
        this.notify(farmer.profile_id, 'Consultation assigned', `${this.profileById(c.assigned_agronomist_id)?.full_name} will handle your ${c.type === 'call' ? 'call' : 'field visit'}.`, 'consultation');
      }
    }
    if (c.assigned_agronomist_id && c.assigned_agronomist_id !== prevAgro) {
      this.notify(c.assigned_agronomist_id, 'New consultation assigned', `You have been assigned a ${c.type === 'call' ? 'call' : 'field visit'} with ${this.toConsultationRow(c).farmer_name} on ${c.preferred_date}.`, 'consultation');
    }
  }

  /* ─────────────────────────── notifications ─────────────────────────── */

  listNotifications(profileId: string): import('@agriconnect/shared').AppNotification[] {
    return this.db.notifications
      .filter((n) => n.profile_id === profileId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  markNotificationsRead(profileId: string, id?: string): void {
    for (const n of this.db.notifications) {
      if (n.profile_id === profileId && (!id || n.id === id)) n.is_read = true;
    }
  }

  protected unreadCount(profileId: string): number {
    return this.db.notifications.filter((n) => n.profile_id === profileId && !n.is_read).length;
  }

  /* ─────────────────────────── dashboards ─────────────────────────── */

  protected monthlySeries(orders: Order[], months = 6): MonthlyPoint[] {
    const now = new Date();
    const points: MonthlyPoint[] = [];
    for (let i = months - 1; i >= 0; i -= 1) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      const inMonth = orders.filter((o) => {
        const t = new Date(o.created_at);
        return t >= start && t < end;
      });
      points.push({
        month: `${monthShort(start)} ${String(start.getFullYear()).slice(2)}`,
        orders: inMonth.length,
        sales: round2(inMonth.filter((o) => isSaleStatus(o.status)).reduce((sum, o) => sum + o.total, 0)),
      });
    }
    return points;
  }

  farmerDashboard(profileId: string): FarmerDashboardData {
    const farmer = this.farmerByProfile(profileId);
    if (!farmer) throw new ApiError('Farmer profile not found for this account');
    const item = this.toFarmerListItem(farmer);
    const orders = this.listOrders({ farmerId: farmer.id });
    const purchases = orders.filter((o) => isPurchaseStatus(o.status));
    const active: string[] = [...ACTIVE_ORDER_STATUSES];
    const consultations = this.listConsultations(this.requireProfile(profileId)).filter(
      (c) => c.status === 'requested' || c.status === 'scheduled',
    );
    const today = this.today();
    const nextVisit =
      this.listVisitSchedules({ villageIds: [farmer.village_id], from: today })
        .filter((v) => v.status === 'planned')
        .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date))[0] ?? null;
    return {
      farmer: item,
      total_orders: purchases.length,
      pending_orders: purchases.filter((o) => active.includes(o.status)).length,
      fulfilled_orders: purchases.filter((o) => o.status === 'delivered' || o.status === 'payment_confirmed').length,
      open_queries: this.db.queries.filter((q) => q.farmer_id === farmer.id && q.status !== 'resolved').length,
      upcoming_consultation: consultations.sort((a, b) => a.preferred_date.localeCompare(b.preferred_date))[0] ?? null,
      recent_orders: orders.slice(0, 4),
      channel_partner: item.channel_partner,
      village: item.village,
      next_visit: nextVisit,
      unread_notifications: this.unreadCount(profileId),
    };
  }

  cpDashboard(profileId: string): CpDashboardData {
    const profile = this.requireProfile(profileId);
    const villages = this.cpVillages(profileId);
    const farmers = this.listFarmers({ cpId: profileId, includeInactive: true });
    const activeFarmers = farmers.filter((f) => f.is_active && f.profile.is_active);
    const orders = this.db.orders.filter((o) => o.channel_partner_id === profileId);
    const salesOrders = orders.filter((o) => isSaleStatus(o.status));
    const active: string[] = [...ACTIVE_ORDER_STATUSES];
    const start = seasonStart();
    const current = getCurrentSeason();

    const idle: CpFarmerInsight[] = [];
    for (const f of activeFarmers) {
      const own = orders.filter((o) => o.farmer_id === f.id && isPurchaseStatus(o.status));
      const inSeason = own.filter((o) => new Date(o.created_at) >= start);
      if (inSeason.length > 0) continue;
      idle.push({
        farmer_id: f.id,
        farmer_name: f.profile.full_name,
        village_name: f.village?.name ?? '—',
        phone: f.profile.phone,
        total_orders: own.length,
        last_order_at: f.last_order_at,
        days_since_last_order: f.last_order_at ? daysBetween(f.last_order_at) : null,
        reason: own.length === 0 ? 'never_purchased' : 'no_orders_this_season',
      });
    }
    idle.sort((a, b) => (b.days_since_last_order ?? 9999) - (a.days_since_last_order ?? 9999));

    const villageWise = villages.map((vid) => {
      const village = this.villageById(vid);
      const vOrders = orders.filter((o) => o.village_id === vid);
      return {
        village_id: vid,
        village_name: village?.name ?? '—',
        farmers: farmers.filter((f) => f.village_id === vid).length,
        orders: vOrders.length,
        sales: round2(vOrders.filter((o) => isSaleStatus(o.status)).reduce((s, o) => s + o.total, 0)),
      };
    });

    const cropCounts = new Map<string, number>();
    for (const f of activeFarmers) {
      const crops = this.db.farmerCrops
        .filter((fc) => fc.farmer_id === f.id && isCurrentSeason(fc.season, fc.year))
        .map((fc) => this.db.crops.find((c) => c.id === fc.crop_id)?.name)
        .filter((n): n is string => !!n);
      for (const name of Array.from(new Set(crops))) cropCounts.set(name, (cropCounts.get(name) ?? 0) + 1);
    }

    const today = this.today();
    const todayVisits = this.listVisitSchedules({ from: today, to: today }).filter(
      (s) => s.profile_id === profileId || villages.includes(s.village_id),
    );

    return {
      total_farmers: farmers.length,
      active_farmers: activeFarmers.length,
      inactive_farmers: farmers.length - activeFarmers.length,
      orders_placed: orders.length,
      orders_delivered: orders.filter((o) => o.status === 'delivered' || o.status === 'payment_confirmed').length,
      orders_pending: orders.filter((o) => active.includes(o.status)).length,
      idle_farmers: idle,
      village_wise: villageWise,
      crop_wise: Array.from(cropCounts.entries()).map(([crop, count]) => ({ crop, farmers: count })).sort((a, b) => b.farmers - a.farmers),
      month_wise: this.monthlySeries(orders),
      commission: this.commissionSummaryForProfile(profileId, 'yearly'),
      today_attendance: this.getTodayAttendance(profileId),
      today_visits: todayVisits,
      unread_notifications: this.unreadCount(profileId),
      current_season: { season: current.season, year: current.year, label: currentSeasonLabel() },
    };
  }

  agronomistDashboard(profileId: string): AgronomistDashboardData {
    const profile = this.requireProfile(profileId);
    const villageIds = this.agroVillages(profileId);
    const villageRows = villageIds
      .map((vid) => {
        const v = this.villageById(vid);
        if (!v) return null;
        return {
          ...v,
          channel_partner: this.profileById(v.assigned_channel_partner_id) ?? null,
          farmers: this.db.farmers.filter((f) => f.village_id === vid && f.is_active).length,
        };
      })
      .filter((v): v is NonNullable<typeof v> => v !== null);

    const cpMap = new Map<string, { profile: Profile; villages: string[]; farmers: number; orders: number }>();
    for (const v of villageRows) {
      const cpId = v.assigned_channel_partner_id;
      const cpProfile = this.profileById(cpId);
      if (!cpId || !cpProfile) continue;
      const entry = cpMap.get(cpId) ?? { profile: cpProfile, villages: [], farmers: 0, orders: 0 };
      entry.villages.push(v.name);
      entry.farmers += v.farmers;
      entry.orders += this.db.orders.filter((o) => o.village_id === v.id).length;
      cpMap.set(cpId, entry);
    }

    const orders = this.db.orders.filter((o) => (o.village_id ? villageIds.includes(o.village_id) : false));
    const active: string[] = [...ACTIVE_ORDER_STATUSES];
    const schedules = this.db.visitSchedules.filter((s) => s.profile_id === profileId);
    const today = this.today();
    const todaySchedule = schedules.find((s) => s.scheduled_date === today) ?? null;
    const openQueries = this.listQueries({ profile }).filter((q) => q.status !== 'resolved');

    return {
      villages: villageRows,
      cps: Array.from(cpMap.values()),
      total_farmers: this.db.farmers.filter((f) => villageIds.includes(f.village_id) && f.is_active).length,
      total_orders: orders.length,
      orders_pending: orders.filter((o) => active.includes(o.status)).length,
      visits_planned: schedules.filter((s) => s.status === 'planned' && s.scheduled_date >= today).length,
      visits_completed: schedules.filter((s) => s.status === 'completed').length,
      today_schedule: todaySchedule ? this.toVisitScheduleRow(todaySchedule) : null,
      commission: this.commissionSummaryForProfile(profileId, 'yearly'),
      open_queries: openQueries.length,
      recent_queries: openQueries.slice(0, 5),
      today_attendance: this.getTodayAttendance(profileId),
      unread_notifications: this.unreadCount(profileId),
    };
  }

  adminDashboard(): AdminDashboardData {
    const allOrders = this.db.orders;
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const active: string[] = [...ACTIVE_ORDER_STATUSES];
    const salesOrders = allOrders.filter((o) => isSaleStatus(o.status));
    const inventory = this.listInventory();
    const activeFarmers = this.db.farmers.filter((f) => f.is_active && this.profileById(f.profile_id)?.is_active);
    const monthOrders = allOrders.filter((o) => new Date(o.created_at).getTime() >= monthStart);
    const ledger = this.db.commissionLedger;

    const statusCounts = new Map<string, number>();
    for (const o of allOrders) statusCounts.set(o.status, (statusCounts.get(o.status) ?? 0) + 1);
    const ordersByStatus = ORDER_STATUSES.map((status) => ({ status, count: statusCounts.get(status) ?? 0 })).filter((s) => s.count > 0);

    const categorySales = new Map<string, number>();
    const productSales = new Map<string, { qty: number; sales: number }>();
    for (const o of salesOrders) {
      for (const item of this.db.orderItems.filter((i) => i.order_id === o.id)) {
        const variant = this.db.variants.find((v) => v.id === item.variant_id);
        const product = this.productById(variant?.product_id);
        const category = this.db.categories.find((c) => c.id === product?.category_id)?.name ?? 'Other';
        categorySales.set(category, (categorySales.get(category) ?? 0) + item.line_total);
        const prev = productSales.get(item.product_name) ?? { qty: 0, sales: 0 };
        productSales.set(item.product_name, { qty: prev.qty + item.qty, sales: prev.sales + item.line_total });
      }
    }

    const pendingQueries = this.db.queries
      .filter((q) => q.status !== 'resolved')
      .map((q) => this.toQueryRow(q))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    const upcomingConsultations = this.db.consultations
      .filter((c) => c.status === 'requested' || c.status === 'scheduled')
      .map((c) => this.toConsultationRow(c))
      .sort((a, b) => a.preferred_date.localeCompare(b.preferred_date));
    const today = this.today();
    const staff = this.db.profiles.filter((p) => (p.role === 'channel_partner' || p.role === 'agronomist') && p.is_active);
    const checkedIn = new Set(this.db.attendance.filter((a) => a.date === today && a.check_in_at).map((a) => a.profile_id));

    return {
      kpis: {
        total_farmers: this.db.farmers.length,
        active_farmers: activeFarmers.length,
        total_orders: allOrders.length,
        orders_this_month: monthOrders.length,
        revenue_total: round2(salesOrders.reduce((s, o) => s + o.total, 0)),
        revenue_this_month: round2(
          monthOrders.filter((o) => isSaleStatus(o.status)).reduce((s, o) => s + o.total, 0),
        ),
        pending_orders: allOrders.filter((o) => active.includes(o.status)).length,
        cod_pending_amount: round2(
          salesOrders.filter((o) => o.payment_status === 'pending').reduce((s, o) => s + o.total, 0),
        ),
        low_stock_count: inventory.filter((i) => i.stock_status === 'low_stock' && i.is_active).length,
        out_of_stock_count: inventory.filter((i) => i.stock_status === 'out_of_stock' && i.is_active).length,
        open_queries: pendingQueries.length,
        total_commission_paid: round2(ledger.filter((e) => e.status === 'received').reduce((s, e) => s + e.amount, 0)),
        pending_commission: round2(ledger.filter((e) => e.status !== 'received').reduce((s, e) => s + e.amount, 0)),
        active_cps: this.db.profiles.filter((p) => p.role === 'channel_partner' && p.is_active).length,
        active_agronomists: this.db.profiles.filter((p) => p.role === 'agronomist' && p.is_active).length,
        villages_covered: this.db.villages.filter((v) => v.is_active).length,
      },
      orders_by_status: ordersByStatus,
      sales_by_month: this.monthlySeries(allOrders, 6),
      sales_by_category: Array.from(categorySales.entries())
        .map(([category, sales]) => ({ category, sales: round2(sales) }))
        .sort((a, b) => b.sales - a.sales),
      sales_by_source: ORDER_SOURCES.map((source) => {
        const rows = allOrders.filter((o) => o.source === source);
        return {
          source,
          count: rows.length,
          sales: round2(rows.filter((o) => isSaleStatus(o.status)).reduce((s, o) => s + o.total, 0)),
        };
      }),
      top_products: Array.from(productSales.entries())
        .map(([product_name, v]) => ({ product_name, qty: v.qty, sales: round2(v.sales) }))
        .sort((a, b) => b.sales - a.sales)
        .slice(0, 5),
      low_stock: inventory.filter((i) => i.stock_status !== 'in_stock' && i.is_active).slice(0, 6),
      recent_orders: this.listOrders({ limit: 6 }),
      pending_queries: pendingQueries.slice(0, 5),
      upcoming_consultations: upcomingConsultations.slice(0, 5),
      today_attendance: { checked_in: checkedIn.size, total_staff: staff.length },
    };
  }
}
