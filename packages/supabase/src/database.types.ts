/**
 * Database schema types for the AgriConnect Supabase project.
 *
 * This is shared infrastructure rather than feature logic: Supabase needs one
 * `Database` schema type (`SupabaseClient<Database>`), so all tables/views/
 * functions stay in this single file. It mirrors `supabase/migrations/*` and
 * can be regenerated with:
 *   supabase gen types typescript --project-id <ref> --schema public > packages/supabase/src/database.types.ts
 */

import type {
  AgronomistVillage,
  AppNotification,
  Attendance,
  Brand,
  Category,
  CommissionLedgerEntry,
  CommissionRule,
  Consultation,
  Crop,
  CropProblem,
  CropSolution,
  CropStage,
  Farmer,
  FarmerCrop,
  FarmerQuery,
  Inventory,
  Order,
  OrderItem,
  OrderStatusHistory,
  Product,
  ProductTag,
  ProductVariant,
  Profile,
  StockLedgerEntry,
  Village,
  VisitReport,
  VisitSchedule,
} from '@agriconnect/shared';

type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

/**
 * Mapped copy of a domain interface. TypeScript only gives implicit index
 * signatures to type aliases/mapped types (not interfaces), which supabase-js
 * requires for a schema to satisfy `GenericSchema`.
 */
type RowOf<T> = { [K in keyof T]: T[K] };

type TableDef<Row, Required extends keyof Row = never> = {
  Row: RowOf<Row>;
  Insert: Partial<RowOf<Row>> & Pick<RowOf<Row>, Required>;
  Update: Partial<RowOf<Row>>;
  Relationships: [];
};

type ViewDef<Row> = {
  Row: RowOf<Row>;
  Insert: RowOf<Row>;
  Update: RowOf<Row>;
  Relationships: [];
};

/* ─────────────────────────── SQL view row shapes ─────────────────────────── */

export interface FarmerSummaryView {
  farmer_id: string;
  farmer_name: string;
  phone: string;
  village_id: string;
  village_name: string;
  district: string;
  channel_partner_id: string | null;
  channel_partner_name: string | null;
  agronomist_name: string | null;
  address: string | null;
  is_active: boolean;
  total_orders: number;
  delivered_orders: number;
  cancelled_orders: number;
  total_spent: number;
  last_order_at: string | null;
  orders_this_season: number;
  registered_at: string;
}

export interface OrderSummaryView {
  order_id: string;
  order_no: string;
  source: string;
  status: string;
  payment_status: string;
  farmer_name: string;
  village_name: string | null;
  placed_by_name: string | null;
  channel_partner_name: string | null;
  agronomist_name: string | null;
  item_count: number;
  total_qty: number;
  subtotal: number;
  discount: number;
  total: number;
  is_on_hold: boolean;
  created_at: string;
}

export interface SalesByProductView {
  product_id: string;
  product_name: string;
  category_name: string | null;
  brand_name: string | null;
  pack_size: string;
  variant_id: string;
  qty_sold: number;
  gross_sales: number;
  orders_count: number;
}

export interface CpPerformanceView {
  profile_id: string;
  full_name: string;
  phone: string;
  email: string | null;
  is_active: boolean;
  villages_assigned: number;
  farmers_count: number;
  farmers_active: number;
  orders_count: number;
  delivered_orders: number;
  sales_value: number;
  commission_earned: number;
  commission_received: number;
  commission_pending: number;
}

export interface AgronomistPerformanceView {
  profile_id: string;
  full_name: string;
  phone: string;
  is_active: boolean;
  villages_assigned: number;
  farmers_count: number;
  orders_count: number;
  delivered_orders: number;
  sales_value: number;
  visits_planned: number;
  visits_completed: number;
  reports_submitted: number;
  farmers_contacted: number;
  queries_resolved: number;
  commission_earned: number;
  commission_received: number;
}

export interface InventoryStatusView {
  variant_id: string;
  product_id: string;
  product_name: string;
  category_name: string | null;
  brand_name: string | null;
  pack_size: string;
  price: number;
  available_qty: number;
  reserved_qty: number;
  low_stock_threshold: number;
  stock_status: 'in_stock' | 'low_stock' | 'out_of_stock';
  stock_value: number;
  is_active: boolean;
  inventory_id: string;
  image_url: string | null;
}

export interface CommissionSummaryView {
  profile_id: string;
  full_name: string;
  role: 'channel_partner' | 'agronomist';
  entries_count: number;
  earned: number;
  pending: number;
  approved: number;
  received: number;
  balance: number;
}

export interface AttendanceSummaryView {
  profile_id: string;
  full_name: string;
  role: string;
  month: string;
  days_present: number;
  days_checked_out: number;
  avg_hours: number | null;
}

export interface VisitSummaryView {
  report_id: string;
  profile_id: string;
  full_name: string;
  role: string;
  village_id: string;
  village_name: string;
  visit_date: string;
  farmers_contacted: number;
  new_registrations: number;
  orders_generated: number;
  product_discussions: string | null;
  feedback: string | null;
  issues: string | null;
  created_at: string;
}

/* ─────────────────────────── schema consumed by SupabaseClient ─────────────────────────── */

export interface Database {
  public: {
    Tables: {
      // profiles & villages
      profiles: TableDef<Profile, 'id' | 'role' | 'full_name' | 'phone'>;
      villages: TableDef<Village, 'name' | 'taluka' | 'district' | 'state' | 'pincode'>;
      agronomist_villages: TableDef<AgronomistVillage, 'agronomist_id' | 'village_id'>;
      farmers: TableDef<Farmer, 'profile_id' | 'village_id'>;
      farmer_crops: TableDef<FarmerCrop, 'farmer_id' | 'crop_id' | 'season' | 'year'>;
      // catalog: categories, brands, products, packs
      categories: TableDef<Category, 'name'>;
      brands: TableDef<Brand, 'name'>;
      products: TableDef<Product, 'name'>;
      product_variants: TableDef<ProductVariant, 'product_id' | 'pack_size' | 'price'>;
      product_crops: TableDef<ProductTag, 'product_id' | 'name'>;
      product_pests: TableDef<ProductTag, 'product_id' | 'name'>;
      product_diseases: TableDef<ProductTag, 'product_id' | 'name'>;
      // inventory & stock ledger
      inventory: TableDef<Inventory, 'variant_id'>;
      stock_ledger: TableDef<StockLedgerEntry, 'variant_id' | 'type' | 'qty'>;
      // orders
      orders: TableDef<Order, 'order_no' | 'source' | 'farmer_id' | 'total'>;
      order_items: TableDef<OrderItem, 'order_id' | 'variant_id' | 'product_name' | 'pack_size' | 'unit_price' | 'qty' | 'line_total'>;
      order_status_history: TableDef<OrderStatusHistory, 'order_id' | 'status'>;
      // commissions
      commission_rules: TableDef<CommissionRule, 'role' | 'rate_type' | 'rate_value'>;
      commission_ledger: TableDef<CommissionLedgerEntry, 'order_id' | 'order_item_id' | 'profile_id' | 'role' | 'amount'>;
      // field staff: attendance & visits
      attendance: TableDef<Attendance, 'profile_id' | 'date'>;
      visit_schedules: TableDef<VisitSchedule, 'profile_id' | 'village_id' | 'scheduled_date'>;
      visit_reports: TableDef<VisitReport, 'profile_id' | 'role' | 'village_id' | 'visit_date'>;
      // crop calendar
      crops: TableDef<Crop, 'name'>;
      crop_stages: TableDef<CropStage, 'crop_id' | 'name' | 'order_index'>;
      crop_problems: TableDef<CropProblem, 'stage_id' | 'name'>;
      crop_solutions: TableDef<CropSolution, 'problem_id'>;
      // queries, consultations, notifications
      queries: TableDef<FarmerQuery, 'farmer_id' | 'subject' | 'description'>;
      consultations: TableDef<Consultation, 'farmer_id' | 'type' | 'preferred_date'>;
      notifications: TableDef<AppNotification, 'profile_id' | 'title' | 'body'>;
    };
    Views: {
      farmer_summary: ViewDef<FarmerSummaryView>;
      order_summary: ViewDef<OrderSummaryView>;
      sales_by_product: ViewDef<SalesByProductView>;
      cp_performance: ViewDef<CpPerformanceView>;
      agronomist_performance: ViewDef<AgronomistPerformanceView>;
      inventory_status: ViewDef<InventoryStatusView>;

      commission_summary: ViewDef<CommissionSummaryView>;
      attendance_summary: ViewDef<AttendanceSummaryView>;
      visit_summary: ViewDef<VisitSummaryView>;
    };
    // SQL RPC functions called through sb.rpc(...)
    Functions: {
      place_order: {
        Args: {
          p_farmer_id: string;
          p_source: Order['source'];
          p_items: Json;
          p_delivery_address?: string | null;
          p_note?: string | null;
          p_placed_by?: string | null;
        };
        Returns: string;
      };
      update_order_status: {
        Args: {
          p_order_id: string;
          p_status: Order['status'];
          p_note?: string | null;
          p_changed_by?: string | null;
          p_payment_collected?: boolean | null;
        };
        Returns: Json;
      };
      calculate_commission: {
        Args: { p_order_id: string };
        Returns: Json;
      };
      mark_attendance_in: {
        Args: {
          p_lat?: number | null;
          p_lng?: number | null;
          p_photo_url?: string | null;
          p_note?: string | null;
          p_profile_id?: string | null;
          p_date?: string | null;
        };
        Returns: Attendance;
      };
      mark_attendance_out: {
        Args: { p_profile_id?: string | null; p_date?: string | null };
        Returns: Attendance;
      };
      resolve_query: {
        Args: { p_query_id: string; p_note: string };
        Returns: undefined;
      };
      generate_visit_timetable: {
        Args: { p_agronomist_id: string; p_start_date?: string | null; p_days?: number };
        Returns: number;
      };
      set_commission_status: {
        Args: { p_entry_id: string; p_status: CommissionLedgerEntry['status'] };
        Returns: undefined;
      };
      register_farmer: {
        Args: {
          p_full_name: string;
          p_phone: string;
          p_village_id: string;
          p_address: string;
          p_pincode: string;
          p_email?: string | null;
          p_photo_url?: string | null;
          p_registered_by?: string | null;
        };
        Returns: Json;
      };
    };
    // Postgres enum types mirroring the values used by tables above
    Enums: {
      user_role: Profile['role'];
      order_source: Order['source'];
      order_status: Order['status'];
      payment_status: Order['payment_status'];
      ledger_type: StockLedgerEntry['type'];
      commission_role: CommissionRule['role'];
      rate_type: CommissionRule['rate_type'];
      commission_status: CommissionLedgerEntry['status'];
      visit_status: VisitSchedule['status'];
      query_status: FarmerQuery['status'];
      consultation_type: Consultation['type'];
      consultation_status: Consultation['status'];
    };
    CompositeTypes: Record<string, never>;
  };
}

export type { Json };
