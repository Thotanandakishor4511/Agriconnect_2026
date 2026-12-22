import { toDateKey, type Attendance } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../supabase-client';
import { hasValidLimit, paginateRows } from '../../supabase-helpers';
import type { AttendanceCheckInInput, AttendanceContract, AttendanceListParams } from './attendance.contract';
import { createAttendanceRepository } from './attendance.repository';

/** Public attendance contract (`AgriApi['attendance']`). */
export type AttendanceService = AttendanceContract;

/**
 * Business operations for staff attendance: today's row, check-in/out via SQL
 * RPCs and enriched attendance history.
 */
export function createAttendanceService(sb: AgriSupabaseClient): AttendanceService {
  const repo = createAttendanceRepository(sb);

  return {
    /** Returns today's attendance row for a profile, or null when not checked in. */
    async getTodayAttendanceByProfileId(profileId): Promise<Attendance | null> {
      return repo.findAttendanceByProfileIdAndDate(profileId, toDateKey());
    },

    /** Records a check-in for today through the `mark_attendance_in` RPC. */
    async recordAttendanceCheckIn(input: AttendanceCheckInInput) {
      return repo.insertAttendanceCheckInViaRpc({
        lat: input.lat ?? null,
        lng: input.lng ?? null,
        photoUrl: input.photoUrl ?? null,
        note: input.note ?? null,
        profileId: input.profileId,
        date: toDateKey(),
      });
    },

    /** Records a check-out for today through the `mark_attendance_out` RPC. */
    async recordAttendanceCheckOutByProfileId(profileId) {
      return repo.updateAttendanceCheckOutViaRpc(profileId, toDateKey());
    },

    /** Lists enriched attendance rows filtered by profile/date range/role and optionally paginated. */
    async listAttendanceRecords(params: AttendanceListParams = {}) {
      // Role lives on the joined profile, so only push SQL pagination when no role filter is used.
      const rows = await repo.listAttendanceRows({
        profileId: params.profileId,
        from: params.from,
        to: params.to,
        limit: params.role ? undefined : params.limit,
        offset: params.role ? undefined : params.offset,
      });
      const enriched = await repo.enrichAttendanceRowsWithProfile(rows);
      if (!params.role) return hasValidLimit(params.limit) ? enriched : paginateRows(enriched, params);
      const filtered = enriched.filter((a) => a.role === params.role);
      return paginateRows(filtered, params);
    },
  };
}
