import type {
  AdminDashboardData,
  AdminUserInput,
  AgronomistDashboardData,
  AppNotification,
  Attendance,
  AttendanceRow,
  Brand,
  Category,
  CommissionEntryView,
  CommissionRole,
  CommissionRule,
  CommissionStatus,
  CommissionSummary,
  Consultation,
  ConsultationRow,
  ConsultationStatus,
  ConsultationType,
  CpDashboardData,
  Crop,
  CropCalendar,
  CropProblem,
  CropSolution,
  CropStage,
  FarmerDashboardData,
  FarmerDetail,
  FarmerListItem,
  FarmerQuery,
  InventoryRow,
  Order,
  OrderSource,
  OrderStatus,
  OrderWithRelations,
  PaymentStatus,
  PhoneLookup,
  PlaceOrderInput,
  Product,
  ProductDetail,
  ProductFilters,
  ProductInput,
  ProductListItem,
  ProductVariant,
  Profile,
  QueryRow,
  RegisterFarmerInput,
  ReportId,
  ReportRange,
  ReportResult,
  Role,
  Season,
  StockLedgerRow,
  StockStatus,
  UserRow,
  VariantInput,
  Village,
  VillageRow,
  VisitReportRow,
  VisitReportValues,
  VisitSchedule,
  VisitScheduleRow,
} from '@agriconnect/shared';

export interface OrderListParams {
  farmerId?: string;
  cpId?: string;
  agronomistId?: string;
  placedByProfileId?: string;
  villageIds?: string[];
  statuses?: OrderStatus[];
  source?: OrderSource;
  paymentStatus?: PaymentStatus;
  search?: string;
  from?: string;
  to?: string;
  limit?: number;
}

export interface UpdateOrderStatusInput {
  orderId: string;
  status: OrderStatus;
  note?: string;
  actor: Profile;
  paymentCollected?: boolean;
}

export interface FarmerListParams {
  cpId?: string;
  agronomistId?: string;
  villageIds?: string[];
  search?: string;
  includeInactive?: boolean;
}

export interface StockAdjustInput {
  variantId: string;
  type: 'received' | 'damaged' | 'adjustment';
  qty: number;
  note: string;
  profileId: string;
}

export interface VillageInput {
  id?: string;
  name: string;
  taluka: string;
  district: string;
  state: string;
  pincode: string;
  assigned_channel_partner_id?: string | null;
  is_active?: boolean;
}

export interface CommissionRuleInput {
  id?: string;
  role: CommissionRole;
  product_id?: string | null;
  category_id?: string | null;
  rate_type: CommissionRule['rate_type'];
  rate_value: number;
  is_active?: boolean;
}

export interface CommissionListParams {
  status?: CommissionStatus;
  role?: CommissionRole;
  range?: ReportRange;
  search?: string;
}

export interface AttendanceListParams {
  profileId?: string;
  from?: string;
  to?: string;
  role?: Role;
}

export interface VisitScheduleParams {
  profileId?: string;
  villageIds?: string[];
  from?: string;
  to?: string;
  role?: Role;
  limit?: number;
}

export interface VisitReportParams {
  profileId?: string;
  villageIds?: string[];
  role?: Role;
  range?: ReportRange;
  limit?: number;
}

export interface QueryListParams {
  profile: Profile;
  search?: string;
}

export interface ConsultationListParams {
  profile: Profile;
}

export interface ConsultationUpdatePatch {
  status?: ConsultationStatus;
  assignedAgronomistId?: string | null;
  preferredDate?: string;
}

export interface AttendanceCheckInInput {
  profileId: string;
  lat?: number | null;
  lng?: number | null;
  photoUrl?: string | null;
  note?: string;
}

export interface VisitCompleteInput {
  scheduleId: string;
  profile: Profile;
  report: VisitReportValues;
}

export interface AdminCropInput {
  id?: string;
  name: string;
  image_url: string;
}

export interface AdminStageInput {
  id?: string;
  crop_id: string;
  name: string;
  order_index: number;
}

export interface AdminProblemInput {
  id?: string;
  stage_id: string;
  name: string;
  description: string;
}

export interface AdminSolutionInput {
  id?: string;
  problem_id: string;
  product_id: string | null;
  per_acre_dose: string;
  note: string;
}

export interface AgriApi {
  mode: 'demo' | 'supabase';

  auth: {
    getCurrentProfile(): Promise<Profile | null>;
    onAuthStateChange(cb: (profile: Profile | null) => void): () => void;
    signInWithPassword(email: string, password: string): Promise<Profile>;
    lookupPhone(phone: string): Promise<PhoneLookup>;
    verifyPhoneOtp(phone: string, code: string): Promise<{ profile: Profile | null; needsRegistration: boolean }>;
    registerFarmer(input: RegisterFarmerInput): Promise<Profile>;
    signOut(): Promise<void>;
  };

  catalog: {
    listCategories(): Promise<Category[]>;
    listBrands(): Promise<Brand[]>;
    listProducts(filters?: ProductFilters): Promise<ProductListItem[]>;
    getProduct(id: string): Promise<ProductDetail | null>;
    listCrops(): Promise<Crop[]>;
    getCropCalendars(): Promise<CropCalendar[]>;
  };

  locations: {
    listVillages(): Promise<VillageRow[]>;
  };

  farmers: {
    getByProfile(profileId: string): Promise<FarmerListItem | null>;
    getById(farmerId: string): Promise<FarmerDetail | null>;
    list(params?: FarmerListParams): Promise<FarmerListItem[]>;
    register(input: RegisterFarmerInput, registeredBy?: Profile): Promise<FarmerDetail>;
    setActive(farmerId: string, isActive: boolean): Promise<void>;
    update(farmerId: string, patch: { address?: string; pincode?: string; village_id?: string }): Promise<void>;
  };

  orders: {
    list(params?: OrderListParams): Promise<OrderWithRelations[]>;
    get(orderId: string): Promise<OrderWithRelations | null>;
    place(input: PlaceOrderInput): Promise<OrderWithRelations>;
    updateStatus(input: UpdateOrderStatusInput): Promise<OrderWithRelations>;
    cancel(orderId: string, reason: string, actor: Profile): Promise<OrderWithRelations>;
  };

  inventory: {
    list(params?: { search?: string; stockStatus?: StockStatus }): Promise<InventoryRow[]>;
    adjust(input: StockAdjustInput): Promise<void>;
    ledger(params?: { variantId?: string; limit?: number }): Promise<StockLedgerRow[]>;
  };

  commissions: {
    summaryForProfile(profileId: string, range?: ReportRange): Promise<CommissionSummary>;
    listAll(params?: CommissionListParams): Promise<CommissionEntryView[]>;
    setStatus(entryId: string, status: CommissionStatus): Promise<void>;
    listRules(): Promise<CommissionRule[]>;
    saveRule(input: CommissionRuleInput): Promise<CommissionRule>;
    deleteRule(ruleId: string): Promise<void>;
  };

  attendance: {
    getToday(profileId: string): Promise<Attendance | null>;
    checkIn(input: AttendanceCheckInInput): Promise<Attendance>;
    checkOut(profileId: string): Promise<Attendance>;
    list(params?: AttendanceListParams): Promise<AttendanceRow[]>;
  };

  visits: {
    listSchedules(params?: VisitScheduleParams): Promise<VisitScheduleRow[]>;
    complete(input: VisitCompleteInput): Promise<VisitReportRow>;
    listReports(params?: VisitReportParams): Promise<VisitReportRow[]>;
    generateTimetable(agronomistId: string, days?: number): Promise<number>;
  };

  queries: {
    list(params: QueryListParams): Promise<QueryRow[]>;
    create(input: { farmerId: string; subject: string; description: string; profile: Profile }): Promise<QueryRow>;
    start(queryId: string, profile: Profile): Promise<void>;
    resolve(queryId: string, note: string, profile: Profile): Promise<void>;
  };

  consultations: {
    list(profile: Profile): Promise<ConsultationRow[]>;
    create(input: { farmerId: string; type: ConsultationType; preferredDate: string; notes: string; profile: Profile }): Promise<ConsultationRow>;
    update(consultationId: string, patch: ConsultationUpdatePatch, profile: Profile): Promise<void>;
  };

  notifications: {
    list(profileId: string): Promise<AppNotification[]>;
    markRead(profileId: string, id?: string): Promise<void>;
  };

  dashboard: {
    farmer(profileId: string): Promise<FarmerDashboardData>;
    cp(profileId: string): Promise<CpDashboardData>;
    agronomist(profileId: string): Promise<AgronomistDashboardData>;
    admin(): Promise<AdminDashboardData>;
  };

  admin: {
    listUsers(role?: Role): Promise<UserRow[]>;
    createUser(input: AdminUserInput): Promise<Profile>;
    setUserActive(profileId: string, isActive: boolean): Promise<void>;
    updateUser(profileId: string, patch: Partial<Pick<Profile, 'full_name' | 'phone' | 'email'>>): Promise<void>;
    setAgronomistVillages(agronomistId: string, villageIds: string[]): Promise<void>;
    saveVillage(input: VillageInput): Promise<Village>;
    setVillageActive(villageId: string, isActive: boolean): Promise<void>;
    assignVillageCp(villageId: string, cpId: string | null): Promise<void>;
    saveCategory(input: { id?: string; name: string; parent_id: string | null }): Promise<Category>;
    saveBrand(input: { id?: string; name: string; logo_url?: string | null }): Promise<Brand>;
    deleteBrand(brandId: string): Promise<void>;
    saveProduct(input: ProductInput): Promise<Product>;
    setProductActive(productId: string, isActive: boolean): Promise<void>;
    saveVariant(input: VariantInput): Promise<ProductVariant>;
    setVariantActive(variantId: string, isActive: boolean): Promise<void>;
    saveCrop(input: AdminCropInput): Promise<Crop>;
    saveCropStage(input: AdminStageInput): Promise<CropStage>;
    deleteCropStage(stageId: string): Promise<void>;
    saveCropProblem(input: AdminProblemInput): Promise<CropProblem>;
    deleteCropProblem(problemId: string): Promise<void>;
    saveCropSolution(input: AdminSolutionInput): Promise<CropSolution>;
    deleteCropSolution(solutionId: string): Promise<void>;
    addFarmerCrop(farmerId: string, cropId: string, season: Season, year: number): Promise<void>;
    removeFarmerCrop(farmerId: string, cropId: string): Promise<void>;
    resetDemo(): Promise<void>;
  };

  reports: {
    get(reportId: ReportId, range?: ReportRange): Promise<ReportResult>;
  };

  storage: {
    upload(bucket: 'avatars' | 'visit-photos' | 'product-images', uri: string, userId: string): Promise<string>;
  };
}

export type { Order, OrderStatus, ProductVariant, Consultation, FarmerQuery, VisitSchedule, AppNotification };
