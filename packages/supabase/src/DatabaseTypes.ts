/**
 * Database schema types for the Agri Connect Supabase project.
 *
 * This is shared infrastructure rather than module logic: Supabase needs one
 * `Database` schema type (`SupabaseClient<Database>`), so all tables/views/
 * functions stay in this single file. It mirrors `supabase/migrations/*` and
 * can be regenerated with:
 *   supabase gen types typescript --project-id <ref> --schema public > Embedded `DatabaseTypes.ts`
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
      order_summary: ViewDef<OrderSummaryView>;
      inventory_status: ViewDef<InventoryStatusView>;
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
      get_admin_dashboard_summary: {
        Args: Record<string, never>;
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
