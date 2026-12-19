export { getApi, createSupabaseApi } from './supabase-api';
export { createDemoApi, configureDemoPersistence, DEMO_MOCK_OTP } from './demo-api';
export type { DemoPersistence } from './demo-api';
export { ApiError } from './demo-core';
export { getSupabase, isDemoMode, apiMode, hasSupabaseConfig } from './supabase-client';
export type { AgriSupabaseClient } from './supabase-client';
export type {
  AgriApi,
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
} from './api-contract';
export type { Database, Json } from './database.types';
