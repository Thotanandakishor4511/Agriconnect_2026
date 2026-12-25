import type { Attendance, AttendanceRow, Role } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../SupabaseClient';
import { applyRange, fetchAllRows, fetchProfilesByIds, hasValidLimit, indexById, maybe, unwrap } from '../../SupabaseHelpers';

/**
 * Data access for attendance: daily rows plus the check-in / check-out RPCs.
 */
export function createAttendanceRepository(sb: AgriSupabaseClient) {
  return {
    /** Loads one profile's attendance row for a date (null when not marked yet). */
    async findAttendanceByProfileIdAndDate(profileId: string, date: string): Promise<Attendance | null> {
      return maybe<Attendance>(
        sb.from('attendance').select('*').eq('profile_id', profileId).eq('date', date).maybeSingle(),
      );
    },

    /** Calls the SQL RPC that records a check-in with optional location/photo/note. */
    async insertAttendanceCheckInViaRpc(payload: {
      lat: number | null;
      lng: number | null;
      photoUrl: string | null;
      note: string | null;
      profileId: string;
      date: string;
    }): Promise<Attendance> {
      return unwrap<Attendance>(
        sb.rpc('mark_attendance_in', {
          p_lat: payload.lat,
          p_lng: payload.lng,
          p_photo_url: payload.photoUrl,
          p_note: payload.note,
          p_profile_id: payload.profileId,
          p_date: payload.date,
        }),
        'Check-in failed',
      );
    },

    /** Calls the SQL RPC that records a check-out for a date. */
    async updateAttendanceCheckOutViaRpc(profileId: string, date: string): Promise<Attendance> {
      return unwrap<Attendance>(
        sb.rpc('mark_attendance_out', { p_profile_id: profileId, p_date: date }),
        'Check-out failed',
      );
    },

    /** Reads attendance rows filtered by profile/date range, newest first, with optional SQL pagination. */
    async listAttendanceRows(params: {
      profileId?: string;
      from?: string;
      to?: string;
      limit?: number;
      offset?: number;
    }): Promise<Attendance[]> {
      let q = sb.from('attendance').select('*');
      if (params.profileId) q = q.eq('profile_id', params.profileId);
      if (params.from) q = q.gte('date', params.from);
      if (params.to) q = q.lte('date', params.to);
      const ordered = q.order('date', { ascending: false }).order('check_in_at', { ascending: false });
      if (hasValidLimit(params.limit)) return unwrap<Attendance[]>(applyRange(ordered, params));
      return fetchAllRows<Attendance>((from, to) => ordered.range(from, to));
    },

    /** Attaches staff name and role to raw attendance rows for display. */
    async enrichAttendanceRowsWithProfile(rows: Attendance[]): Promise<AttendanceRow[]> {
      if (!rows.length) return [];
      const profiles = await fetchProfilesByIds(sb, rows.map((r) => r.profile_id));
      const profileMap = indexById(profiles);
      return rows.map((a) => {
        const p = profileMap.get(a.profile_id);
        return { ...a, profile_name: p?.full_name ?? 'Unknown', role: (p?.role ?? 'channel_partner') as Role };
      });
    },
  };
}

export type AttendanceRepository = ReturnType<typeof createAttendanceRepository>;
