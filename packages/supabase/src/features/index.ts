/**
 * Single public entry point for all backend feature contracts, service
 * factories and the repositories injected across feature boundaries.
 * Feature-local repositories stay internal to their feature folder.
 */

/* ─────────────────────────── contracts ─────────────────────────── */

export type { AttendanceCheckInInput, AttendanceContract, AttendanceListParams } from './attendance/attendance.contract';
export type { AuthContract } from './auth/auth.contract';
export type { CommissionListParams, CommissionRuleInput, CommissionsContract } from './commissions/commissions.contract';
export type { ConsultationListParams, ConsultationUpdatePatch, ConsultationsContract } from './consultations/consultations.contract';
export type {
  AdminCropInput,
  AdminProblemInput,
  AdminSolutionInput,
  AdminStageInput,
  CropsAdminContract,
  CropsCatalogContract,
} from './crops/crops.contract';
export type { DashboardContract } from './dashboard/dashboard.contract';
export type { FarmerCropsAdminContract, FarmerListParams, FarmersContract } from './farmers/farmers.contract';
export type { InventoryContract, StockAdjustInput } from './inventory/inventory.contract';
export type { LocationsAdminContract, LocationsContract, VillageInput } from './locations/locations.contract';
export type { NotificationsContract } from './notifications/notifications.contract';
export type { OrderListParams, OrdersContract, UpdateOrderStatusInput } from './orders/orders.contract';
export type { ProductsAdminContract, ProductsCatalogContract } from './products/products.contract';
export type { QueriesContract, QueryListParams } from './queries/queries.contract';
export type { ReportsContract } from './reports/reports.contract';
export type { StorageContract } from './storage/storage.contract';
export type { UsersAdminContract } from './users/users.contract';
export type { VisitCompleteInput, VisitReportParams, VisitScheduleParams, VisitsContract } from './visits/visits.contract';

/* ─────────────────────────── service factories ─────────────────────────── */

export { createAttendanceService } from './attendance/attendance.service';
export { createAuthService } from './auth/auth.service';
export { createCommissionsService } from './commissions/commissions.service';
export { createConsultationsService } from './consultations/consultations.service';
export { createCropsService } from './crops/crops.service';
export { createDashboardService } from './dashboard/dashboard.service';
export { createFarmerCropsAdminService } from './farmers/farmer-crops.service';
export { createFarmersService } from './farmers/farmers.service';
export { createInventoryService } from './inventory/inventory.service';
export { createLocationsService } from './locations/locations.service';
export { createNotificationsService } from './notifications/notifications.service';
export { createOrdersService } from './orders/orders.service';
export { createProductsService } from './products/products.service';
export { createQueriesService } from './queries/queries.service';
export { createReportsService } from './reports/reports.service';
export { createStorageService } from './storage/storage.service';
export { createUsersService } from './users/users.service';
export { createVisitsService } from './visits/visits.service';

/* ─────────────────────────── repositories injected across features ─────────────────────────── */

export { createCommissionsRepository } from './commissions/commissions.repository';
export { createConsultationsRepository } from './consultations/consultations.repository';
export { createFarmersRepository } from './farmers/farmers.repository';
export { createInventoryRepository } from './inventory/inventory.repository';
export { createOrdersRepository } from './orders/orders.repository';
export { createQueriesRepository } from './queries/queries.repository';
export { createVisitsRepository } from './visits/visits.repository';
