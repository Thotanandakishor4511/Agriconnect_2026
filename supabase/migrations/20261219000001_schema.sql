-- ============================================================================
-- AgriConnect · 0001 Schema
-- Enums, tables, indexes, constraints
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

-- ── Enums ───────────────────────────────────────────────────────────────────
do $$ begin create type public.user_role as enum ('farmer', 'channel_partner', 'agronomist', 'admin'); exception when duplicate_object then null; end $$;
do $$ begin create type public.order_source as enum ('farmer', 'channel_partner', 'agronomist'); exception when duplicate_object then null; end $$;
do $$ begin create type public.order_status as enum ('new', 'under_review', 'on_hold', 'accepted', 'processing', 'ready_for_delivery', 'out_for_delivery', 'delivered', 'payment_pending', 'payment_confirmed', 'rejected', 'cancelled'); exception when duplicate_object then null; end $$;
do $$ begin create type public.payment_status as enum ('pending', 'collected'); exception when duplicate_object then null; end $$;
do $$ begin create type public.ledger_type as enum ('received', 'reserved', 'deducted', 'released', 'damaged', 'adjustment'); exception when duplicate_object then null; end $$;
do $$ begin create type public.commission_role as enum ('channel_partner', 'agronomist'); exception when duplicate_object then null; end $$;
do $$ begin create type public.rate_type as enum ('percentage', 'fixed'); exception when duplicate_object then null; end $$;
do $$ begin create type public.commission_status as enum ('pending', 'approved', 'received'); exception when duplicate_object then null; end $$;
do $$ begin create type public.visit_status as enum ('planned', 'completed', 'missed'); exception when duplicate_object then null; end $$;
do $$ begin create type public.query_status as enum ('open', 'in_progress', 'resolved'); exception when duplicate_object then null; end $$;
do $$ begin create type public.consultation_type as enum ('call', 'field_visit'); exception when duplicate_object then null; end $$;
do $$ begin create type public.consultation_status as enum ('requested', 'scheduled', 'completed', 'cancelled'); exception when duplicate_object then null; end $$;

-- ── Profiles ────────────────────────────────────────────────────────────────
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  role public.user_role not null default 'farmer',
  full_name text not null check (char_length(trim(full_name)) >= 2),
  phone text not null unique check (phone ~ '^[6-9][0-9]{9}$'),
  email text unique,
  avatar_url text,
  is_active boolean not null default true,
  language text not null default 'en',
  created_at timestamptz not null default now()
);

-- ── Villages & assignments ──────────────────────────────────────────────────
create table if not exists public.villages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  taluka text not null,
  district text not null,
  state text not null,
  pincode text not null check (pincode ~ '^[0-9]{6}$'),
  assigned_channel_partner_id uuid references public.profiles(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (name, taluka, district)
);

create table if not exists public.agronomist_villages (
  agronomist_id uuid not null references public.profiles(id) on delete cascade,
  village_id uuid not null references public.villages(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (agronomist_id, village_id)
);

-- ── Crops & crop calendar ───────────────────────────────────────────────────
create table if not exists public.crops (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  image_url text
);

create table if not exists public.crop_stages (
  id uuid primary key default gen_random_uuid(),
  crop_id uuid not null references public.crops(id) on delete cascade,
  name text not null,
  order_index integer not null default 0
);

create table if not exists public.crop_problems (
  id uuid primary key default gen_random_uuid(),
  stage_id uuid not null references public.crop_stages(id) on delete cascade,
  name text not null,
  description text
);

-- ── Farmers ─────────────────────────────────────────────────────────────────
create table if not exists public.farmers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  village_id uuid not null references public.villages(id),
  channel_partner_id uuid references public.profiles(id) on delete set null,
  address text,
  pincode text check (pincode is null or pincode ~ '^[0-9]{6}$'),
  photo_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.farmer_crops (
  farmer_id uuid not null references public.farmers(id) on delete cascade,
  crop_id uuid not null references public.crops(id) on delete cascade,
  season text not null check (season in ('Kharif', 'Rabi', 'Summer', 'Perennial')),
  year integer not null check (year between 2000 and 2100),
  primary key (farmer_id, crop_id, season, year)
);

-- ── Catalog ─────────────────────────────────────────────────────────────────
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  parent_id uuid references public.categories(id) on delete set null
);

create table if not exists public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  logo_url text
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  brand_id uuid references public.brands(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  description text,
  composition text,
  specifications text,
  usage_instructions text,
  recommended_dosage text,
  images jsonb not null default '[]'::jsonb check (jsonb_typeof(images) = 'array'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  pack_size text not null,
  price numeric(12, 2) not null check (price >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (product_id, pack_size)
);

create table if not exists public.product_crops (
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null,
  primary key (product_id, name)
);

create table if not exists public.product_pests (
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null,
  primary key (product_id, name)
);

create table if not exists public.product_diseases (
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null,
  primary key (product_id, name)
);

create table if not exists public.crop_solutions (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid not null references public.crop_problems(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  per_acre_dose text,
  note text
);

-- ── Inventory & stock ledger ────────────────────────────────────────────────
create table if not exists public.inventory (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null unique references public.product_variants(id) on delete cascade,
  available_qty integer not null default 0 check (available_qty >= 0),
  reserved_qty integer not null default 0 check (reserved_qty >= 0),
  low_stock_threshold integer not null default 20 check (low_stock_threshold >= 0),
  updated_at timestamptz not null default now()
);

-- ── Orders ──────────────────────────────────────────────────────────────────
create sequence if not exists public.order_no_seq start 1000;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no text not null unique,
  source public.order_source not null,
  farmer_id uuid not null references public.farmers(id),
  placed_by_profile_id uuid references public.profiles(id) on delete set null,
  channel_partner_id uuid references public.profiles(id) on delete set null,
  agronomist_id uuid references public.profiles(id) on delete set null,
  status public.order_status not null default 'new',
  payment_status public.payment_status not null default 'pending',
  subtotal numeric(12, 2) not null default 0 check (subtotal >= 0),
  discount numeric(12, 2) not null default 0 check (discount >= 0),
  total numeric(12, 2) not null default 0 check (total >= 0),
  delivery_address text,
  village_id uuid references public.villages(id) on delete set null,
  is_on_hold boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  variant_id uuid not null references public.product_variants(id),
  product_name text not null,
  pack_size text not null,
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  qty integer not null check (qty > 0),
  line_total numeric(12, 2) not null check (line_total >= 0)
);

create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  status public.order_status not null,
  changed_by uuid references public.profiles(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.stock_ledger (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  type public.ledger_type not null,
  qty integer not null,
  order_id uuid references public.orders(id) on delete set null,
  note text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ── Commissions ─────────────────────────────────────────────────────────────
create table if not exists public.commission_rules (
  id uuid primary key default gen_random_uuid(),
  role public.commission_role not null,
  product_id uuid references public.products(id) on delete cascade,
  category_id uuid references public.categories(id) on delete cascade,
  rate_type public.rate_type not null,
  rate_value numeric(12, 2) not null check (rate_value > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (product_id is null or category_id is null)
);

-- One active rule per role and scope: product-specific, category, or global default.
create unique index if not exists commission_rules_product_uidx on public.commission_rules (role, product_id) where product_id is not null and is_active;
create unique index if not exists commission_rules_category_uidx on public.commission_rules (role, category_id) where category_id is not null and is_active;
create unique index if not exists commission_rules_global_uidx on public.commission_rules (role) where product_id is null and category_id is null and is_active;

create table if not exists public.commission_ledger (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  order_item_id uuid not null references public.order_items(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  role public.commission_role not null,
  amount numeric(12, 2) not null check (amount > 0),
  status public.commission_status not null default 'pending',
  settled_at timestamptz,
  created_at timestamptz not null default now(),
  unique (order_item_id, profile_id, role)
);

-- ── Field operations ────────────────────────────────────────────────────────
create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  date date not null default current_date,
  check_in_at timestamptz,
  check_out_at timestamptz,
  check_in_lat double precision,
  check_in_lng double precision,
  check_in_photo_url text,
  note text,
  unique (profile_id, date)
);

create table if not exists public.visit_schedules (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  village_id uuid not null references public.villages(id) on delete cascade,
  scheduled_date date not null,
  status public.visit_status not null default 'planned',
  created_at timestamptz not null default now()
);

create table if not exists public.visit_reports (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  role public.user_role not null,
  village_id uuid not null references public.villages(id) on delete cascade,
  visit_date date not null,
  farmers_contacted integer not null default 0 check (farmers_contacted >= 0),
  new_registrations integer not null default 0 check (new_registrations >= 0),
  orders_generated integer not null default 0 check (orders_generated >= 0),
  product_discussions text,
  feedback text,
  issues text,
  photo_urls jsonb not null default '[]'::jsonb check (jsonb_typeof(photo_urls) = 'array'),
  created_at timestamptz not null default now()
);

-- ── Engagement ──────────────────────────────────────────────────────────────
create table if not exists public.queries (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.farmers(id) on delete cascade,
  village_id uuid references public.villages(id) on delete set null,
  subject text not null,
  description text not null,
  status public.query_status not null default 'open',
  resolution_note text,
  resolved_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.consultations (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.farmers(id) on delete cascade,
  type public.consultation_type not null,
  preferred_date date not null,
  notes text,
  status public.consultation_status not null default 'requested',
  assigned_agronomist_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null,
  type text not null default 'general',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- ── Indexes ─────────────────────────────────────────────────────────────────
create index if not exists villages_cp_idx on public.villages (assigned_channel_partner_id);
create index if not exists agronomist_villages_village_idx on public.agronomist_villages (village_id);
create index if not exists farmers_village_idx on public.farmers (village_id);
create index if not exists farmers_cp_idx on public.farmers (channel_partner_id);
create index if not exists products_category_idx on public.products (category_id);
create index if not exists products_brand_idx on public.products (brand_id);
create index if not exists product_variants_product_idx on public.product_variants (product_id);
create index if not exists crop_stages_crop_idx on public.crop_stages (crop_id);
create index if not exists crop_problems_stage_idx on public.crop_problems (stage_id);
create index if not exists crop_solutions_problem_idx on public.crop_solutions (problem_id);
create index if not exists orders_farmer_idx on public.orders (farmer_id);
create index if not exists orders_cp_idx on public.orders (channel_partner_id);
create index if not exists orders_agro_idx on public.orders (agronomist_id);
create index if not exists orders_village_idx on public.orders (village_id);
create index if not exists orders_status_idx on public.orders (status);
create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists order_items_order_idx on public.order_items (order_id);
create index if not exists order_items_variant_idx on public.order_items (variant_id);
create index if not exists order_history_order_idx on public.order_status_history (order_id);
create index if not exists stock_ledger_variant_idx on public.stock_ledger (variant_id, created_at desc);
create index if not exists stock_ledger_order_idx on public.stock_ledger (order_id);
create index if not exists commission_ledger_profile_idx on public.commission_ledger (profile_id, created_at desc);
create index if not exists commission_ledger_order_idx on public.commission_ledger (order_id);
create index if not exists commission_rules_role_idx on public.commission_rules (role);
create index if not exists attendance_profile_idx on public.attendance (profile_id, date desc);
create index if not exists visit_schedules_profile_idx on public.visit_schedules (profile_id, scheduled_date);
create index if not exists visit_schedules_village_idx on public.visit_schedules (village_id);
create index if not exists visit_reports_profile_idx on public.visit_reports (profile_id, visit_date desc);
create index if not exists visit_reports_village_idx on public.visit_reports (village_id);
create index if not exists queries_farmer_idx on public.queries (farmer_id);
create index if not exists queries_village_idx on public.queries (village_id);
create index if not exists consultations_farmer_idx on public.consultations (farmer_id);
create index if not exists notifications_profile_idx on public.notifications (profile_id, is_read, created_at desc);
