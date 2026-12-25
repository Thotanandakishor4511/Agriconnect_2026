import type {
  Role,
  VisitReport,
  VisitReportRow,
  VisitSchedule,
  VisitScheduleRow,
} from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../SupabaseClient';
import { applyRange, fetchAllRows, fetchInChunks, fetchProfilesByIds, fetchVillages, hasValidLimit, indexById, maybe, unwrap } from '../../SupabaseHelpers';

/**
 * Data access for field visits: visit schedules, completed visit reports and
 * the timetable generation RPC.
 */
export function createVisitsRepository(sb: AgriSupabaseClient) {
  return {
    /** Reads visit schedules filtered by profile, village list and date range. */
    async listVisitScheduleRows(params: { profileId?: string; villageIds?: string[]; from?: string; to?: string }): Promise<VisitSchedule[]> {
      let q = sb.from('visit_schedules').select('*');
      if (params.profileId) q = q.eq('profile_id', params.profileId);
      if (params.villageIds) {
        if (!params.villageIds.length) return [];
        q = q.in('village_id', params.villageIds);
      }
      if (params.from) q = q.gte('scheduled_date', params.from);
      if (params.to) q = q.lte('scheduled_date', params.to);
      const ordered = q.order('scheduled_date', { ascending: true });
      return fetchAllRows<VisitSchedule>((from, to) => ordered.range(from, to));
    },

    /** Loads one visit schedule by id; returns null when missing. */
    async findVisitScheduleById(scheduleId: string): Promise<VisitSchedule | null> {
      return maybe<VisitSchedule>(sb.from('visit_schedules').select('*').eq('id', scheduleId).maybeSingle());
    },

    /** Marks a visit schedule as completed. */
    async updateVisitScheduleCompletedById(scheduleId: string): Promise<void> {
      await unwrap(sb.from('visit_schedules').update({ status: 'completed' }).eq('id', scheduleId));
    },

    /** Inserts a completed visit report and returns the saved row. */
    async insertVisitReportRow(payload: Omit<VisitReport, 'id' | 'created_at'>): Promise<VisitReport> {
      return unwrap<VisitReport>(sb.from('visit_reports').insert(payload).select('*').single());
    },

    /** Reads visit reports filtered by profile, village list and minimum visit date with optional SQL pagination. */
    async listVisitReportRows(params: {
      profileId?: string;
      villageIds?: string[];
      fromDate?: string;
      limit?: number;
      offset?: number;
    }): Promise<VisitReport[]> {
      let q = sb.from('visit_reports').select('*');
      if (params.profileId) q = q.eq('profile_id', params.profileId);
      if (params.villageIds) q = q.in('village_id', params.villageIds);
      if (params.fromDate) q = q.gte('visit_date', params.fromDate);
      const ordered = q.order('visit_date', { ascending: false }).order('created_at', { ascending: false });
      if (hasValidLimit(params.limit)) return unwrap<VisitReport[]>(applyRange(ordered, params));
      return fetchAllRows<VisitReport>((from, to) => ordered.range(from, to));
    },

    /** Calls the SQL RPC that generates a visit timetable for an agronomist. */
    async generateVisitTimetableViaRpc(agronomistId: string, startDate: string, days: number): Promise<number> {
      const n = await unwrap<number>(
        sb.rpc('generate_visit_timetable', { p_agronomist_id: agronomistId, p_start_date: startDate, p_days: days }),
      );
      return Number(n ?? 0);
    },

    /** Attaches village and staff names/roles to raw visit report rows for display. */
    async enrichVisitReportRows(reports: VisitReport[]): Promise<VisitReportRow[]> {
      if (!reports.length) return [];
      const [profiles, villages] = await Promise.all([
        fetchProfilesByIds(sb, reports.map((r) => r.profile_id)),
        fetchVillages(sb),
      ]);
      const profileMap = indexById(profiles);
      const villageMap = indexById(villages);
      return reports.map((r) => {
        const profile = profileMap.get(r.profile_id);
        return {
          ...r,
          village_name: villageMap.get(r.village_id)?.name ?? 'Unknown village',
          profile_name: profile?.full_name ?? 'Unknown',
          profile_role: (profile?.role ?? r.role) as Role,
        };
      });
    },

    /** Attaches village, staff role and whether a report exists to raw visit schedule rows. */
    async enrichVisitScheduleRows(schedules: VisitSchedule[]): Promise<VisitScheduleRow[]> {
      if (!schedules.length) return [];
      const dates = schedules.map((s) => s.scheduled_date).sort();
      const minDate = dates[0];
      const maxDate = dates[dates.length - 1];
      const [profiles, villages, reports] = await Promise.all([
        fetchProfilesByIds(sb, schedules.map((s) => s.profile_id)),
        fetchVillages(sb),
        fetchInChunks(schedules.map((s) => s.profile_id), (chunk) =>
          unwrap<Pick<VisitReport, 'profile_id' | 'village_id' | 'visit_date'>[]>(
            sb
              .from('visit_reports')
              .select('profile_id, village_id, visit_date')
              .in('profile_id', chunk)
              .gte('visit_date', minDate)
              .lte('visit_date', maxDate),
          ),
        ),
      ]);
      const profileMap = indexById(profiles);
      const villageMap = indexById(villages);
      const reportKeys = new Set(reports.map((r) => `${r.profile_id}|${r.village_id}|${r.visit_date}`));
      return schedules.map((s) => {
        const profile = profileMap.get(s.profile_id);
        return {
          ...s,
          village: s.village_id ? villageMap.get(s.village_id) ?? null : null,
          profile_name: profile?.full_name ?? 'Unknown',
          role: (profile?.role ?? 'agronomist') as Role,
          has_report: reportKeys.has(`${s.profile_id}|${s.village_id}|${s.scheduled_date}`),
        };
      });
    },
  };
}

export type VisitsRepository = ReturnType<typeof createVisitsRepository>;
