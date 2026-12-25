export { getApi, createSupabaseApi } from './SupabaseApi';
export type { AgriApi } from './SupabaseApi';

export { getSupabase, hasSupabaseConfig, setSupabaseAuthStorage } from './SupabaseClient';
export type { AgriSupabaseClient, AuthStorageAdapter } from './SupabaseClient';

export type {
  AdminCropInput,
  AdminProblemInput,
  AdminSolutionInput,
  AdminStageInput,
  AttendanceCheckInInput,
  AttendanceListParams,
  CommissionListParams,
  CommissionRuleInput,
  ConsultationListParams,
  ConsultationUpdatePatch,
  FarmerListParams,
  OrderListParams,
  QueryListParams,
  StockAdjustInput,
  UpdateOrderStatusInput,
  VillageInput,
  VisitCompleteInput,
  VisitReportParams,
  VisitScheduleParams,
} from './modules';

export type { Database, Json } from './DatabaseTypes';
