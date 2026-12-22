import { rangeStart, toDateKey } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../supabase-client';
import { hasValidLimit, paginateRows } from '../../supabase-helpers';
import type { VisitCompleteInput, VisitReportParams, VisitScheduleParams, VisitsContract } from './visits.contract';
import { createVisitsRepository } from './visits.repository';

/** Public visits contract (`AgriApi['visits']`). */
export type VisitsService = VisitsContract;

/**
 * Business operations for field visits: schedule listing, visit completion
 * with report submission, report listing and timetable generation.
 */
export function createVisitsService(sb: AgriSupabaseClient): VisitsService {
  const repo = createVisitsRepository(sb);

  return {
    /** Lists enriched visit schedules filtered by profile/villages/date and role. */
    async listVisitSchedules(params: VisitScheduleParams = {}) {
      const rows = await repo.listVisitScheduleRows({
        profileId: params.profileId,
        villageIds: params.villageIds,
        from: params.from,
        to: params.to,
      });
      const enriched = await repo.enrichVisitScheduleRows(rows);
      const filtered = params.role ? enriched.filter((s) => s.role === params.role) : enriched;
      const sorted = filtered.sort(
        (a, b) => a.scheduled_date.localeCompare(b.scheduled_date) || a.profile_name.localeCompare(b.profile_name),
      );
      return paginateRows(sorted, { limit: params.limit ?? 500, offset: params.offset });
    },

    /** Completes a scheduled visit, inserts its report and returns the enriched report. */
    async completeVisitWithReport(input: VisitCompleteInput) {
      const schedule = await repo.findVisitScheduleById(input.scheduleId);
      if (!schedule) throw new Error('Visit schedule not found');
      if (schedule.status === 'completed') throw new Error('This visit has already been completed');
      if (input.profile.role !== 'admin' && schedule.profile_id !== input.profile.id) throw new Error('This visit is not assigned to you');
      const r = input.report;
      await repo.updateVisitScheduleCompletedById(schedule.id);
      const role = input.profile.role === 'admin' ? 'agronomist' : input.profile.role;
      const report = await repo.insertVisitReportRow({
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
      });
      const [enriched] = await repo.enrichVisitReportRows([report]);
      return (
        enriched ?? {
          ...report,
          village_name: 'Unknown village',
          profile_name: input.profile.full_name,
          profile_role: input.profile.role,
        }
      );
    },

    /** Lists enriched visit reports filtered by profile/villages/range/role and optionally paginated. */
    async listVisitReports(params: VisitReportParams = {}) {
      // Role lives on the joined profile, so only push SQL pagination when no role filter is used.
      const rows = await repo.listVisitReportRows({
        profileId: params.profileId,
        villageIds: params.villageIds,
        fromDate: params.range ? toDateKey(rangeStart(params.range)) : undefined,
        limit: params.role ? undefined : params.limit,
        offset: params.role ? undefined : params.offset,
      });
      const enriched = await repo.enrichVisitReportRows(rows);
      if (!params.role) {
        return hasValidLimit(params.limit) ? enriched : paginateRows(enriched, params);
      }
      const filtered = enriched.filter((r) => r.profile_role === params.role);
      filtered.sort((a, b) => b.visit_date.localeCompare(a.visit_date) || b.created_at.localeCompare(a.created_at));
      return paginateRows(filtered, params);
    },

    /** Calls the timetable RPC for an agronomist and returns the number of visits generated. */
    async generateVisitTimetableByAgronomistId(agronomistId, days = 14) {
      return repo.generateVisitTimetableViaRpc(agronomistId, toDateKey(), days);
    },
  };
}
