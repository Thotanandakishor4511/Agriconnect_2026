import type {
  COMMISSION_ROLES,
  COMMISSION_STATUSES,
  CONSULTATION_STATUSES,
  CONSULTATION_TYPES,
  LEDGER_TYPES,
  MOBILE_ROLES,
  ORDER_SOURCES,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  QUERY_STATUSES,
  RATE_TYPES,
  REPORT_RANGES,
  ROLES,
  SEASONS,
  STOCK_STATUSES,
  VISIT_STATUSES,
} from './Constants';

export type Role = (typeof ROLES)[number];
export type MobileRole = (typeof MOBILE_ROLES)[number];
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type OrderSource = (typeof ORDER_SOURCES)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type LedgerType = (typeof LEDGER_TYPES)[number];
export type CommissionRole = (typeof COMMISSION_ROLES)[number];
export type RateType = (typeof RATE_TYPES)[number];
export type CommissionStatus = (typeof COMMISSION_STATUSES)[number];
export type VisitStatus = (typeof VISIT_STATUSES)[number];
export type QueryStatus = (typeof QUERY_STATUSES)[number];
export type ConsultationType = (typeof CONSULTATION_TYPES)[number];
export type ConsultationStatus = (typeof CONSULTATION_STATUSES)[number];
export type Season = (typeof SEASONS)[number];
export type StockStatus = (typeof STOCK_STATUSES)[number];
export type ReportRange = (typeof REPORT_RANGES)[number];

/* ─────────────────────────── Tables ─────────────────────────── */

export interface Profile {
  id: string;
  role: Role;
  full_name: string;
  phone: string;
  email: string | null;
  avatar_url: string | null;
  is_active: boolean;
  language: string;
  created_at: string;
}

export interface Village {
  id: string;
  name: string;
  taluka: string;
  district: string;
  state: string;
  pincode: string;
  assigned_channel_partner_id: string | null;
  is_active: boolean;
}

export interface AgronomistVillage {
  agronomist_id: string;
  village_id: string;
}

export interface Farmer {
  id: string;
  profile_id: string;
  village_id: string;
  channel_partner_id: string | null;
  address: string | null;
  pincode: string | null;
  photo_url: string | null;
  is_active: boolean;
  created_at: string;
}

export interface FarmerCrop {
  farmer_id: string;
  crop_id: string;
  season: Season;
  year: number;
}

export interface Category {
  id: string;
  name: string;
  parent_id: string | null;
}

export interface Brand {
  id: string;
  name: string;
  logo_url: string | null;
}

export interface Product {
  id: string;
  name: string;
  brand_id: string | null;
  category_id: string | null;
  description: string | null;
  composition: string | null;
  specifications: string | null;
  usage_instructions: string | null;
  recommended_dosage: string | null;
  images: string[];
  is_active: boolean;
  created_at: string;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  pack_size: string;
  price: number;
  is_active: boolean;
}

export interface ProductTag {
  product_id: string;
  name: string;
}

export interface Inventory {
  id: string;
  variant_id: string;
  available_qty: number;
  reserved_qty: number;
  low_stock_threshold: number;
  updated_at: string;
}

export interface StockLedgerEntry {
  id: string;
  variant_id: string;
  type: LedgerType;
  qty: number;
  order_id: string | null;
  note: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Order {
  id: string;
  order_no: string;
  source: OrderSource;
  farmer_id: string;
  placed_by_profile_id: string | null;
  channel_partner_id: string | null;
  agronomist_id: string | null;
  status: OrderStatus;
  payment_status: PaymentStatus;
  subtotal: number;
  discount: number;
  total: number;
  delivery_address: string | null;
  village_id: string | null;
  is_on_hold: boolean;
  created_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  variant_id: string;
  product_name: string;
  pack_size: string;
  unit_price: number;
  qty: number;
  line_total: number;
  /** Product image snapshot used in UI (not stored in DB — joined). */
  image_url?: string | null;
}

export interface OrderStatusHistory {
  id: string;
  order_id: string;
  status: OrderStatus;
  changed_by: string | null;
  note: string | null;
  created_at: string;
}

export interface CommissionRule {
  id: string;
  role: CommissionRole;
  product_id: string | null;
  category_id: string | null;
  rate_type: RateType;
  rate_value: number;
  is_active: boolean;
}

export interface CommissionLedgerEntry {
  id: string;
  order_id: string;
  order_item_id: string;
  profile_id: string;
  role: CommissionRole;
  amount: number;
  status: CommissionStatus;
  settled_at: string | null;
  created_at: string;
}

export interface Attendance {
  id: string;
  profile_id: string;
  date: string;
  check_in_at: string | null;
  check_out_at: string | null;
  check_in_lat: number | null;
  check_in_lng: number | null;
  check_in_photo_url: string | null;
  note: string | null;
}

export interface VisitSchedule {
  id: string;
  profile_id: string;
  village_id: string;
  scheduled_date: string;
  status: VisitStatus;
}

export interface VisitReport {
  id: string;
  profile_id: string;
  role: Role;
  village_id: string;
  visit_date: string;
  farmers_contacted: number;
  new_registrations: number;
  orders_generated: number;
  product_discussions: string | null;
  feedback: string | null;
  issues: string | null;
  photo_urls: string[];
  created_at: string;
}

export interface Crop {
  id: string;
  name: string;
  image_url: string | null;
}

export interface CropStage {
  id: string;
  crop_id: string;
  name: string;
  order_index: number;
}

export interface CropProblem {
  id: string;
  stage_id: string;
  name: string;
  description: string | null;
}

export interface CropSolution {
  id: string;
  problem_id: string;
  product_id: string | null;
  per_acre_dose: string | null;
  note: string | null;
}

export interface FarmerQuery {
  id: string;
  farmer_id: string;
  village_id: string | null;
  subject: string;
  description: string;
  status: QueryStatus;
  resolution_note: string | null;
  resolved_by: string | null;
  created_at: string;
}

export interface Consultation {
  id: string;
  farmer_id: string;
  type: ConsultationType;
  preferred_date: string;
  notes: string | null;
  status: ConsultationStatus;
  assigned_agronomist_id: string | null;
  created_at: string;
}

export interface AppNotification {
  id: string;
  profile_id: string;
  title: string;
  body: string;
  type: string;
  is_read: boolean;
  created_at: string;
}

/* ─────────────────────── Joined / view models ─────────────────────── */

export interface VariantWithStock extends ProductVariant {
  available_qty: number;
  reserved_qty: number;
  low_stock_threshold: number;
  stock_status: StockStatus;
  in_stock: boolean;
}

export interface ProductListItem extends Product {
  category: Category | null;
  brand: Brand | null;
  variants: VariantWithStock[];
  min_price: number;
  max_price: number;
  in_stock: boolean;
  crops: string[];
  pests: string[];
  diseases: string[];
}

export type ProductDetail = ProductListItem;

export interface ProductFilters {
  search?: string;
  categoryId?: string;
  brandId?: string;
  crop?: string;
  pest?: string;
  disease?: string;
  inStockOnly?: boolean;
  includeInactive?: boolean;
}

export interface FarmerListItem extends Farmer {
  profile: Profile;
  village: Village | null;
  channel_partner: Profile | null;
  agronomist: Profile | null;
  total_orders: number;
  total_spent: number;
  last_order_at: string | null;
  ordered_this_season: boolean;
  crops: string[];
}

export interface FarmerDetail extends FarmerListItem {
  crops_detail: { crop_id: string; name: string; season: Season; year: number }[];
  recent_orders: OrderWithRelations[];
}

export interface OrderWithRelations extends Order {
  farmer_name: string;
  farmer_phone: string;
  village_name: string | null;
  placed_by_name: string | null;
  channel_partner_name: string | null;
  agronomist_name: string | null;
  items: OrderItem[];
  history: OrderStatusHistory[];
}

export interface PlaceOrderInput {
  farmerId: string;
  source: OrderSource;
  placedByProfileId: string;
  items: { variantId: string; qty: number }[];
  deliveryAddress?: string;
  villageId?: string;
  note?: string;
}

export interface StockLedgerRow extends StockLedgerEntry {
  product_name: string;
  pack_size: string;
  variant_label: string;
  created_by_name: string | null;
  order_no: string | null;
}

export interface InventoryRow {
  inventory_id: string;
  variant_id: string;
  product_id: string;
  product_name: string;
  category_name: string | null;
  brand_name: string | null;
  image_url: string | null;
  pack_size: string;
  price: number;
  available_qty: number;
  reserved_qty: number;
  low_stock_threshold: number;
  stock_status: StockStatus;
  is_active: boolean;
}

export interface CommissionEntryView extends CommissionLedgerEntry {
  order_no: string;
  order_date: string;
  product_name: string;
  pack_size: string;
  qty: number;
  line_total: number;
  profile_name: string;
  farmer_name: string;
}

export interface CommissionSummary {
  earned: number; // all entries (pending + approved + received)
  pending: number;
  approved: number;
  received: number;
  balance: number; // earned - received
  entries: CommissionEntryView[];
}

export interface AttendanceRow extends Attendance {
  profile_name: string;
  role: Role;
}

export interface VisitScheduleRow extends VisitSchedule {
  village: Village | null;
  profile_name: string;
  role: Role;
  has_report: boolean;
}

export interface VisitReportRow extends VisitReport {
  village_name: string;
  profile_name: string;
  profile_role: Role;
}

export interface QueryRow extends FarmerQuery {
  farmer_name: string;
  farmer_phone: string;
  village_name: string | null;
  resolved_by_name: string | null;
  resolved_by_role: Role | null;
}

export interface ConsultationRow extends Consultation {
  farmer_name: string;
  farmer_phone: string;
  village_name: string | null;
  assigned_agronomist_name: string | null;
}

export interface CropCalendarStage extends CropStage {
  problems: (CropProblem & {
    solutions: (CropSolution & {
      product: {
        id: string;
        name: string;
        image_url: string | null;
        price: number;
        pack_size: string;
        variant_id: string | null;
        in_stock: boolean;
      } | null;
    })[];
  })[];
}

export interface CropCalendar extends Crop {
  stages: CropCalendarStage[];
}

export interface NotificationRow extends AppNotification {}

export interface AuthUser {
  profile: Profile;
}

export interface PhoneLookup {
  exists: boolean;
  profile: Profile | null;
}

export interface RegisterFarmerInput {
  full_name: string;
  phone: string;
  email?: string;
  /** Required for real-mode self-registration (email + password sign-in). */
  password?: string;
  village_id: string;
  address: string;
  pincode: string;
  photo_url?: string | null;
  language?: string;
  crop_ids?: string[];
}

export interface RegisterMobileAccountInput {
  role: MobileRole;
  full_name: string;
  phone: string;
  email: string;
  password: string;
  /** Required when role is farmer. */
  village_id?: string;
  address?: string;
  pincode?: string;
  photo_url?: string | null;
  crop_ids?: string[];
}

export interface FarmerDashboardData {
  farmer: FarmerListItem;
  total_orders: number;
  pending_orders: number;
  fulfilled_orders: number;
  open_queries: number;
  upcoming_consultation: ConsultationRow | null;
  recent_orders: OrderWithRelations[];
  channel_partner: Profile | null;
  village: Village | null;
  next_visit: VisitScheduleRow | null;
  unread_notifications: number;
}

export interface ChannelPartnerFarmerInsight {
  farmer_id: string;
  farmer_name: string;
  village_name: string;
  phone: string;
  total_orders: number;
  last_order_at: string | null;
  days_since_last_order: number | null;
  reason: 'never_purchased' | 'no_orders_this_season';
}

export interface MonthlyPoint {
  month: string; // e.g. "Jul"
  orders: number;
  sales: number;
}

export interface ChannelPartnerDashboardData {
  total_farmers: number;
  active_farmers: number;
  inactive_farmers: number;
  orders_placed: number;
  orders_delivered: number;
  orders_pending: number;
  idle_farmers: ChannelPartnerFarmerInsight[];
  village_wise: { village_id: string; village_name: string; farmers: number; orders: number; sales: number }[];
  crop_wise: { crop: string; farmers: number }[];
  month_wise: MonthlyPoint[];
  commission: CommissionSummary;
  today_attendance: Attendance | null;
  today_visits: VisitScheduleRow[];
  unread_notifications: number;
  current_season: { season: Season; year: number; label: string };
}

export interface AgronomistDashboardData {
  villages: (Village & { channel_partner: Profile | null; farmers: number })[];
  channel_partners: { profile: Profile; villages: string[]; farmers: number; orders: number }[];
  total_farmers: number;
  total_orders: number;
  orders_pending: number;
  visits_planned: number;
  visits_completed: number;
  today_schedule: VisitScheduleRow | null;
  commission: CommissionSummary;
  open_queries: number;
  recent_queries: QueryRow[];
  today_attendance: Attendance | null;
  unread_notifications: number;
}

export interface AdminDashboardData {
  kpis: {
    total_farmers: number;
    active_farmers: number;
    total_orders: number;
    orders_this_month: number;
    revenue_total: number;
    revenue_this_month: number;
    pending_orders: number;
    cod_pending_amount: number;
    low_stock_count: number;
    out_of_stock_count: number;
    open_queries: number;
    total_commission_paid: number;
    pending_commission: number;
    active_channel_partners: number;
    active_agronomists: number;
    villages_covered: number;
  };
  orders_by_status: { status: OrderStatus; count: number }[];
  sales_by_month: MonthlyPoint[];
  sales_by_category: { category: string; sales: number }[];
  sales_by_source: { source: OrderSource; count: number; sales: number }[];
  top_products: { product_name: string; qty: number; sales: number }[];
  low_stock: InventoryRow[];
  recent_orders: OrderWithRelations[];
  pending_queries: QueryRow[];
  upcoming_consultations: ConsultationRow[];
  today_attendance: { checked_in: number; total_staff: number };
}

export interface ReportResult {
  id: string;
  title: string;
  description: string;
  columns: { key: string; label: string; align?: 'left' | 'right' }[];
  rows: Record<string, string | number | null>[];
}

export type ReportId =
  | 'farmers'
  | 'orders'
  | 'sales_by_product'
  | 'channel_partner_performance'
  | 'agronomist_performance'
  | 'field_activity'
  | 'inventory'
  | 'commissions';

export interface UserRow extends Profile {
  villages: { id: string; name: string }[];
  meta?: string;
}

export interface VillageRow extends Village {
  channel_partner: Profile | null;
  agronomists: Profile[];
  farmers_count: number;
  orders_count: number;
}

export interface AdminUserInput {
  full_name: string;
  email: string;
  phone: string;
  role: CommissionRole;
  password?: string;
  village_ids?: string[];
}

export interface ProductInput {
  id?: string;
  name: string;
  brand_id: string | null;
  category_id: string | null;
  description: string;
  composition: string;
  specifications: string;
  usage_instructions: string;
  recommended_dosage: string;
  images: string[];
  is_active: boolean;
  crops: string[];
  pests: string[];
  diseases: string[];
}

export interface VariantInput {
  id?: string;
  product_id: string;
  pack_size: string;
  price: number;
  is_active: boolean;
  opening_stock?: number;
  low_stock_threshold?: number;
}

export interface CropContentInput {
  crop?: { id?: string; name: string; image_url: string };
  stage?: { id?: string; crop_id: string; name: string; order_index: number };
  problem?: { id?: string; stage_id: string; name: string; description: string };
  solution?: { id?: string; problem_id: string; product_id: string | null; per_acre_dose: string; note: string };
}

export interface SignUpAuthInput {
  email?: string;
  phone?: string;
  password: string;
  full_name: string;
  role: Role;
}
