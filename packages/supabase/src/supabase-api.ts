import {
  createAttendanceService,
  createAuthService,
  createCommissionsRepository,
  createCommissionsService,
  createConsultationsRepository,
  createConsultationsService,
  createCropsService,
  createDashboardService,
  createFarmerCropsAdminService,
  createFarmersRepository,
  createFarmersService,
  createInventoryRepository,
  createInventoryService,
  createLocationsService,
  createNotificationsService,
  createOrdersRepository,
  createOrdersService,
  createProductsService,
  createQueriesRepository,
  createQueriesService,
  createReportsService,
  createStorageService,
  createUsersService,
  createVisitsRepository,
  createVisitsService,
  type AttendanceContract,
  type AuthContract,
  type CommissionsContract,
  type ConsultationsContract,
  type CropsAdminContract,
  type CropsCatalogContract,
  type DashboardContract,
  type FarmerCropsAdminContract,
  type FarmersContract,
  type InventoryContract,
  type LocationsAdminContract,
  type LocationsContract,
  type NotificationsContract,
  type OrdersContract,
  type ProductsAdminContract,
  type ProductsCatalogContract,
  type QueriesContract,
  type ReportsContract,
  type StorageContract,
  type UsersAdminContract,
  type VisitsContract,
} from './features';
import { getSupabase } from './supabase-client';

/**
 * The public API surface apps consume. Composed from the feature contracts in
 * `features/<module>/<module>.contract.ts`; implemented once over Supabase by
 * `createSupabaseApi`.
 */
export interface AgriApi {
  mode: 'supabase';

  auth: AuthContract;

  catalog: ProductsCatalogContract & CropsCatalogContract;

  locations: LocationsContract;

  farmers: FarmersContract;

  orders: OrdersContract;

  inventory: InventoryContract;

  commissions: CommissionsContract;

  attendance: AttendanceContract;

  visits: VisitsContract;

  queries: QueriesContract;

  consultations: ConsultationsContract;

  notifications: NotificationsContract;

  dashboard: DashboardContract;

  admin: UsersAdminContract &
    LocationsAdminContract &
    ProductsAdminContract &
    CropsAdminContract &
    FarmerCropsAdminContract;

  reports: ReportsContract;

  storage: StorageContract;
}

/**
 * Composition root (like .NET Program.cs / DI container).
 * Creates every feature service once and joins them into the AgriApi contract.
 */
export function createSupabaseApi(): AgriApi {
  const sb = getSupabase();
  const auth = createAuthService(sb);
  const locations = createLocationsService(sb);
  const storage = createStorageService(sb);
  const orders = createOrdersService(sb);
  const farmers = createFarmersService(sb, orders);
  const products = createProductsService(sb);
  const crops = createCropsService(sb);
  const inventory = createInventoryService(sb);
  const commissions = createCommissionsService(sb);
  const attendance = createAttendanceService(sb);
  const visits = createVisitsService(sb);
  const queries = createQueriesService(sb);
  const consultations = createConsultationsService(sb);
  const notifications = createNotificationsService(sb);
  const farmerCrops = createFarmerCropsAdminService(sb);

  // Repositories shared across feature boundaries (dependency injection).
  const commissionsRepo = createCommissionsRepository(sb);
  const consultationsRepo = createConsultationsRepository(sb);
  const farmersRepo = createFarmersRepository(sb);
  const inventoryRepo = createInventoryRepository(sb);
  const ordersRepo = createOrdersRepository(sb);
  const queriesRepo = createQueriesRepository(sb);
  const visitsRepo = createVisitsRepository(sb);

  const dashboard = createDashboardService(sb, {
    commissions: commissionsRepo,
    consultations: consultationsRepo,
    farmers: farmersRepo,
    inventory: inventoryRepo,
    orders: ordersRepo,
    queries: queriesRepo,
    visits: visitsRepo,
  });
  const users = createUsersService(sb);
  const reports = createReportsService(sb, {
    commissions: commissionsRepo,
    farmers: farmersRepo,
  });

  return {
    mode: 'supabase',
    auth,
    catalog: { ...crops.catalog, ...products.catalog },
    locations: locations.locations,
    storage,
    orders,
    farmers,
    inventory,
    commissions,
    attendance,
    visits,
    queries,
    consultations,
    notifications,
    dashboard,
    admin: {
      ...users,
      ...locations.admin,
      ...crops.admin,
      ...products.admin,
      ...farmerCrops,
    },
    reports,
  };
}

let cached: AgriApi | null = null;

/** Returns the singleton Supabase API for the current environment. */
export function getApi(): AgriApi {
  if (cached) return cached;
  cached = createSupabaseApi();
  return cached;
}
