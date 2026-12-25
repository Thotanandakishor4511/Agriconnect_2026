import type { ReportId, ReportRange, ReportResult } from '@agriconnect/shared';

/** Report methods exposed as `AgriApi['reports']`. */
export interface ReportsContract {
  getReportResultById(reportId: ReportId, range?: ReportRange): Promise<ReportResult>;
}
