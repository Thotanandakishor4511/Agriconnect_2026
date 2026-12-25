import type { Attendance, AttendanceRow, Role } from '@agriconnect/shared';

/** Filters accepted when listing attendance. */
export interface AttendanceListParams {
  profileId?: string;
  from?: string;
  to?: string;
  role?: Role;
  /** Maximum rows to return. */
  limit?: number;
  /** Zero-based row offset for pagination. */
  offset?: number;
}

/** Input for a staff check-in. */
export interface AttendanceCheckInInput {
  profileId: string;
  lat?: number | null;
  lng?: number | null;
  photoUrl?: string | null;
  note?: string;
}

/** Attendance methods exposed as `AgriApi['attendance']`. */
export interface AttendanceContract {
  getTodayAttendanceByProfileId(profileId: string): Promise<Attendance | null>;
  recordAttendanceCheckIn(input: AttendanceCheckInInput): Promise<Attendance>;
  recordAttendanceCheckOutByProfileId(profileId: string): Promise<Attendance>;
  listAttendanceRecords(params?: AttendanceListParams): Promise<AttendanceRow[]>;
}
