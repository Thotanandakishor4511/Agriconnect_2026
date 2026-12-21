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
  getToday(profileId: string): Promise<Attendance | null>;
  checkIn(input: AttendanceCheckInInput): Promise<Attendance>;
  checkOut(profileId: string): Promise<Attendance>;
  list(params?: AttendanceListParams): Promise<AttendanceRow[]>;
}
