import type { Profile, ReportRange, Role, VisitReportRow, VisitReportValues, VisitScheduleRow } from '@agriconnect/shared';

/** Filters accepted when listing visit schedules. */
export interface VisitScheduleParams {
  profileId?: string;
  villageIds?: string[];
  from?: string;
  to?: string;
  role?: Role;
  /** Maximum rows to return (default 500 for schedules). */
  limit?: number;
  /** Zero-based row offset for pagination. */
  offset?: number;
}

/** Filters accepted when listing visit reports. */
export interface VisitReportParams {
  profileId?: string;
  villageIds?: string[];
  role?: Role;
  range?: ReportRange;
  /** Maximum rows to return. */
  limit?: number;
  /** Zero-based row offset for pagination. */
  offset?: number;
}

/** Input for completing a scheduled visit with its report. */
export interface VisitCompleteInput {
  scheduleId: string;
  profile: Profile;
  report: VisitReportValues;
}

/** Visit methods exposed as `AgriApi['visits']`. */
export interface VisitsContract {
  listSchedules(params?: VisitScheduleParams): Promise<VisitScheduleRow[]>;
  complete(input: VisitCompleteInput): Promise<VisitReportRow>;
  listReports(params?: VisitReportParams): Promise<VisitReportRow[]>;
  generateTimetable(agronomistId: string, days?: number): Promise<number>;
}
