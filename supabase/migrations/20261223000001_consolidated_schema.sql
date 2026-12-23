-- ============================================================================
-- Agri Connect · Consolidated schema (single baseline)
-- ----------------------------------------------------------------------------
-- This file is the complete, final public schema for the project:
--   enums, tables, indexes, functions, triggers, RLS policies, reporting
--   views and storage buckets/policies.
--
-- It replaces the previous incremental migrations 0001-0009. Deploy on an
-- empty database, for example from the Supabase SQL editor, or:
--   1. Reconcile remote history if the old migrations were applied there:
--        npx supabase migration repair --status reverted \
--          20261219000001 20261219000002 20261219000003 20261219000004 \
--          20261219000005 20261219185347 20261219190000 20261220000000 \
--          20261221000000
--   2. npx supabase db push --yes --remote <session-pooler-url>
--
-- Auth (auth.users) and Storage files are managed by Supabase and are not
-- recreated here.
-- ============================================================================

-- Standard Supabase privileges (needed if the public schema was recreated).
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;


-- ============================================================================
-- 1. Tables, enums and indexes
-- ============================================================================

-- ============================================================================
-- Tables, enums, indexes and constraints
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

-- ============================================================================
-- 2. Functions and triggers
-- ============================================================================

-- ============================================================================
-- Functions, triggers and RPCs
-- All business mutations run through SECURITY DEFINER functions so that the
-- rules are enforced identically for every client (mobile + admin web).
-- ============================================================================

-- ── Context helpers ─────────────────────────────────────────────────────────

create or replace function public.current_role_name()
returns public.user_role
language sql stable security definer set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and is_active);
$$;

create or replace function public.current_farmer_id()
returns uuid
language sql stable security definer set search_path = public
as $$
  select id from public.farmers where profile_id = auth.uid() limit 1;
$$;

create or replace function public.staff_handles_village(p_village_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select
    public.is_admin()
    or exists (
      select 1 from public.villages v
      where v.id = p_village_id and v.assigned_channel_partner_id = auth.uid()
    )
    or exists (
      select 1 from public.agronomist_villages av
      where av.village_id = p_village_id and av.agronomist_id = auth.uid()
    );
$$;

create or replace function public.notify(
  p_profile_id uuid,
  p_title text,
  p_body text,
  p_type text default 'general',
  p_at timestamptz default now()
) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_profile_id is null then
    return;
  end if;
  insert into public.notifications (profile_id, title, body, type, created_at)
  values (p_profile_id, p_title, p_body, p_type, p_at);
end;
$$;

-- ── Order status transition map (mirrors ORDER_TRANSITIONS in shared) ───────

create or replace function public.order_transition_allowed(p_from public.order_status, p_to public.order_status)
returns boolean
language sql immutable
as $$
  select exists (
    select 1
    from (values
      ('new'::public.order_status, 'under_review'::public.order_status),
      ('new', 'on_hold'), ('new', 'accepted'), ('new', 'rejected'), ('new', 'cancelled'),
      ('under_review', 'on_hold'), ('under_review', 'accepted'), ('under_review', 'rejected'), ('under_review', 'cancelled'),
      ('on_hold', 'under_review'), ('on_hold', 'accepted'), ('on_hold', 'rejected'), ('on_hold', 'cancelled'),
      ('accepted', 'processing'), ('accepted', 'on_hold'), ('accepted', 'cancelled'),
      ('processing', 'ready_for_delivery'), ('processing', 'cancelled'),
      ('ready_for_delivery', 'out_for_delivery'), ('ready_for_delivery', 'cancelled'),
      ('out_for_delivery', 'delivered'), ('out_for_delivery', 'payment_pending'), ('out_for_delivery', 'cancelled'),
      ('payment_pending', 'payment_confirmed'), ('payment_pending', 'cancelled')
    ) as t(f, s)
    where t.f = p_from and t.s = p_to
  );
$$;

-- ── Trigger: create profile for every new auth user ─────────────────────────

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_name text;
  v_phone text;
begin
  if lower(coalesce(new.raw_user_meta_data ->> 'skip_profile', 'false')) = 'true' then
    return new;
  end if;

  -- Ignore any client-supplied role. Only the service role in Edge Functions
  -- can provision staff profiles (agronomist / channel_partner).
  v_name := coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(coalesce(new.email, 'User'), '@', 1));
  v_phone := coalesce(nullif(new.raw_user_meta_data ->> 'phone', ''), nullif(new.phone, ''), '9' || lpad((abs(hashtext(new.id::text)) % 1000000000)::text, 9, '0'));

  insert into public.profiles (id, role, full_name, phone, email, is_active)
  values (new.id, 'farmer', v_name, v_phone, new.email, true)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── Trigger: keep orders.updated_at fresh ───────────────────────────────────

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists orders_touch_updated_at on public.orders;
create trigger orders_touch_updated_at
  before update on public.orders
  for each row execute function public.touch_updated_at();

-- ── place_order ─────────────────────────────────────────────────────────────
-- Atomically validates stock, snapshots prices, reserves stock and records
-- history + notifications. p_items = '[{"variantId":"uuid","qty":2}, ...]'.

create or replace function public.place_order(
  p_farmer_id uuid,
  p_source public.order_source,
  p_items jsonb,
  p_delivery_address text default null,
  p_note text default null,
  p_placed_by uuid default null
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_actor uuid := coalesce(auth.uid(), p_placed_by);
  v_actor_profile public.profiles;
  v_farmer public.farmers;
  v_farmer_profile public.profiles;
  v_village public.villages;
  v_agro uuid;
  v_item jsonb;
  v_variant public.product_variants;
  v_product public.products;
  v_inv public.inventory;
  v_qty integer;
  v_subtotal numeric(12, 2) := 0;
  v_discount numeric(12, 2) := 0;
  v_total numeric(12, 2) := 0;
  v_order_id uuid := gen_random_uuid();
  v_order_no text;
  v_placed_note text;
  v_cp_name text;
begin
  if v_actor is null then
    raise exception 'Not authenticated';
  end if;
  select * into v_actor_profile from public.profiles where id = v_actor;
  if not found or not v_actor_profile.is_active then
    raise exception 'Your account is not active';
  end if;

  select * into v_farmer from public.farmers where id = p_farmer_id for update;
  if not found then raise exception 'Farmer not found'; end if;
  if not v_farmer.is_active then raise exception 'This farmer account is inactive'; end if;
  select * into v_farmer_profile from public.profiles where id = v_farmer.profile_id;
  select * into v_village from public.villages where id = v_farmer.village_id;

  -- Source permissions
  if p_source = 'farmer' then
    if v_actor <> v_farmer.profile_id then
      raise exception 'You can only place orders for your own account';
    end if;
  elsif p_source = 'channel_partner' then
    if v_actor_profile.role <> 'channel_partner'
       or v_farmer.channel_partner_id <> v_actor then
      raise exception 'This farmer is not assigned to you';
    end if;
  elsif p_source = 'agronomist' then
    if v_actor_profile.role <> 'agronomist'
       or not exists (select 1 from public.agronomist_villages av where av.agronomist_id = v_actor and av.village_id = v_farmer.village_id) then
      raise exception 'This farmer is not in your assigned villages';
    end if;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your cart is empty';
  end if;

  -- Pass 1: validate every line without changing stock yet
  for v_item in select * from jsonb_array_elements(p_items) loop
    begin
      v_qty := (v_item ->> 'qty')::integer;
    exception when others then
      raise exception 'Invalid quantity';
    end;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Quantity must be a positive whole number';
    end if;
    select * into v_variant from public.product_variants where id = (v_item ->> 'variantId')::uuid;
    if not found then raise exception 'One of the products in your cart is no longer available'; end if;
    select * into v_product from public.products where id = v_variant.product_id;
    if not found or not v_variant.is_active or not v_product.is_active then
      raise exception 'One of the products in your cart is no longer available';
    end if;
    select * into v_inv from public.inventory where variant_id = v_variant.id for update;
    if not found then raise exception 'Inventory record not found for this pack'; end if;
    if v_inv.available_qty < v_qty then
      if v_inv.available_qty <= 0 then
        raise exception '% (%) is out of stock', v_product.name, v_variant.pack_size;
      else
        raise exception 'Only % pack(s) of % (%) available', v_inv.available_qty, v_product.name, v_variant.pack_size;
      end if;
    end if;
  end loop;

  -- Pass 2: compute totals (5% discount on subtotal >= 5000)
  select coalesce(sum(round((it ->> 'qty')::integer * pv.price, 2)), 0)
    into v_subtotal
  from jsonb_array_elements(p_items) it
  join public.product_variants pv on pv.id = (it ->> 'variantId')::uuid;
  if v_subtotal >= 5000 then
    v_discount := round(v_subtotal * 0.05, 2);
  end if;
  v_total := round(v_subtotal - v_discount, 2);

  v_agro := (select agronomist_id from public.agronomist_villages where village_id = v_farmer.village_id order by created_at limit 1);
  v_order_no := 'AGRI-' || to_char(now(), 'YYYYMMDD') || '-' || lpad(nextval('public.order_no_seq')::text, 4, '0');

  insert into public.orders (
    id, order_no, source, farmer_id, placed_by_profile_id, channel_partner_id, agronomist_id,
    status, payment_status, subtotal, discount, total, delivery_address, village_id, is_on_hold
  ) values (
    v_order_id, v_order_no, p_source, v_farmer.id, v_actor,
    coalesce(v_farmer.channel_partner_id, v_village.assigned_channel_partner_id), v_agro,
    'new', 'pending', v_subtotal, v_discount, v_total,
    coalesce(nullif(trim(p_delivery_address), ''), v_farmer.address), v_farmer.village_id, false
  );

  -- Pass 3: snapshot lines, reserve stock, write ledger
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'qty')::integer;
    select * into v_variant from public.product_variants where id = (v_item ->> 'variantId')::uuid;
    select * into v_product from public.products where id = v_variant.product_id;
    insert into public.order_items (order_id, variant_id, product_name, pack_size, unit_price, qty, line_total)
    values (v_order_id, v_variant.id, v_product.name, v_variant.pack_size, v_variant.price, v_qty, round(v_variant.price * v_qty, 2));

    update public.inventory
       set available_qty = available_qty - v_qty,
           reserved_qty = reserved_qty + v_qty,
           updated_at = now()
     where variant_id = v_variant.id;

    insert into public.stock_ledger (variant_id, type, qty, order_id, note, created_by)
    values (v_variant.id, 'reserved', v_qty, v_order_id, 'Reserved for order ' || v_order_no, v_actor);
  end loop;

  v_placed_note := case p_source
    when 'farmer' then 'Order placed by farmer'
    when 'channel_partner' then 'Placed by Channel Partner ' || v_actor_profile.full_name
    else 'Placed by Agronomist ' || v_actor_profile.full_name
  end;
  insert into public.order_status_history (order_id, status, changed_by, note)
  values (v_order_id, 'new', v_actor, v_placed_note || coalesce(' — ' || nullif(trim(p_note), ''), ''));

  -- Notifications
  if v_actor = v_farmer.profile_id then
    perform public.notify(v_farmer.profile_id, 'Order placed successfully',
      v_order_no || ' (₹' || v_total || ') has been received and is under review by the branch team.', 'order');
  else
    perform public.notify(v_farmer.profile_id, 'Order placed successfully',
      v_actor_profile.full_name || ' placed ' || v_order_no || ' (₹' || v_total || ') on your behalf.', 'order');
    perform public.notify(v_actor, 'Order placed successfully',
      'Order ' || v_order_no || ' for ' || v_farmer_profile.full_name || ' (₹' || v_total || ') has been placed.', 'order');
  end if;
  v_cp_name := (select full_name from public.profiles where id = v_farmer.channel_partner_id);
  if v_farmer.channel_partner_id is not null and v_farmer.channel_partner_id <> v_actor then
    perform public.notify(v_farmer.channel_partner_id, 'New order received',
      'Order ' || v_order_no || ' from ' || v_farmer_profile.full_name || ' (₹' || v_total || ') is waiting for review.', 'order');
  end if;
  if v_agro is not null and v_agro <> v_actor then
    perform public.notify(v_agro, 'New order in your village',
      'Order ' || v_order_no || ' for ' || v_farmer_profile.full_name || ' (₹' || v_total || ') was placed from ' || coalesce(v_village.name, 'your village') || '.', 'order');
  end if;

  return v_order_id;
end;
$$;

-- ── calculate_commission (idempotent) ───────────────────────────────────────
-- Rule resolution: product-specific > category > global default.

create or replace function public.calculate_commission(p_order_id uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_order public.orders;
  v_item record;
  v_role public.commission_role;
  v_profile uuid;
  v_rule public.commission_rules;
  v_amount numeric(12, 2);
  v_created integer := 0;
  v_order_no text;
  v_inserted integer;
begin
  select * into v_order from public.orders where id = p_order_id;
  if not found then raise exception 'Order not found'; end if;
  if v_order.status not in ('delivered', 'payment_pending', 'payment_confirmed') then
    return jsonb_build_object('created', 0);
  end if;
  v_order_no := v_order.order_no;

  for v_role in select unnest(array['channel_partner', 'agronomist']::public.commission_role[]) loop
    v_profile := case v_role when 'channel_partner' then v_order.channel_partner_id else v_order.agronomist_id end;
    continue when v_profile is null;

    for v_item in
      select oi.id, oi.line_total, oi.qty, oi.product_name, p.id as product_id, p.category_id
      from public.order_items oi
      join public.product_variants pv on pv.id = oi.variant_id
      join public.products p on p.id = pv.product_id
      where oi.order_id = p_order_id
    loop
      -- Idempotency: skip if an entry already exists for this item, profile and role
      if exists (
        select 1 from public.commission_ledger
        where order_item_id = v_item.id and profile_id = v_profile and role = v_role
      ) then
        continue;
      end if;

      select * into v_rule from public.commission_rules r
      where r.role = v_role and r.is_active
        and (
          r.product_id = v_item.product_id
          or (r.product_id is null and r.category_id = v_item.category_id)
          or (r.product_id is null and r.category_id is null)
        )
      order by
        case when r.product_id is not null then 0 when r.category_id is not null then 1 else 2 end
      limit 1;
      if not found then
        continue;
      end if;

      v_amount := case v_rule.rate_type
        when 'percentage' then round(v_item.line_total * v_rule.rate_value / 100.0, 2)
        else round(v_rule.rate_value * v_item.qty, 2)
      end;
      if v_amount <= 0 then continue; end if;

      insert into public.commission_ledger (order_id, order_item_id, profile_id, role, amount, status)
      values (p_order_id, v_item.id, v_profile, v_role, v_amount, 'pending')
      on conflict (order_item_id, profile_id, role) do nothing;
      get diagnostics v_inserted = row_count;
      if v_inserted > 0 then
        v_created := v_created + 1;
        perform public.notify(v_profile, 'Commission earned',
          'You earned ₹' || v_amount || ' commission on ' || v_item.product_name || ' (order ' || v_order_no || ').', 'commission');
      end if;
    end loop;
  end loop;

  return jsonb_build_object('created', v_created);
end;
$$;

-- ── update_order_status ─────────────────────────────────────────────────────

create or replace function public.update_order_status(
  p_order_id uuid,
  p_status public.order_status,
  p_note text default null,
  p_changed_by uuid default null,
  p_payment_collected boolean default null
) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_actor uuid := coalesce(auth.uid(), p_changed_by);
  v_actor_profile public.profiles;
  v_order public.orders;
  v_farmer public.farmers;
  v_item record;
  v_prev public.order_status;
  v_note text;
  v_title text;
  v_body text;
  v_is_final boolean;
begin
  if v_actor is null then raise exception 'Not authenticated'; end if;
  select * into v_actor_profile from public.profiles where id = v_actor;
  if not found or not v_actor_profile.is_active then raise exception 'Your account is not active'; end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  select * into v_farmer from public.farmers where id = v_order.farmer_id;

  if v_order.status = p_status then
    raise exception 'Order is already in this status';
  end if;
  if not public.order_transition_allowed(v_order.status, p_status) then
    raise exception 'Cannot move order from "%" to "%"', v_order.status, p_status;
  end if;

  -- Permissions
  if v_actor_profile.role = 'farmer' then
    if p_status <> 'cancelled' or v_farmer.profile_id <> v_actor then
      raise exception 'Farmers cannot update order status directly';
    end if;
  elsif v_actor_profile.role = 'channel_partner' then
    if v_order.channel_partner_id <> v_actor then
      raise exception 'This order is not assigned to you';
    end if;
  elsif v_actor_profile.role = 'agronomist' then
    if not exists (select 1 from public.agronomist_villages av where av.agronomist_id = v_actor and av.village_id = v_order.village_id) then
      raise exception 'This order is not in your villages';
    end if;
  elsif v_actor_profile.role <> 'admin' then
    raise exception 'Not allowed';
  end if;

  v_prev := v_order.status;
  v_is_final := p_status in ('delivered', 'payment_pending', 'payment_confirmed');

  -- Persist the new status before calculating commission so the commission function
  -- sees the order as delivered / payment-confirmed.
  update public.orders
     set status = p_status,
         is_on_hold = (p_status = 'on_hold'),
         payment_status = case
           when p_status in ('delivered', 'payment_confirmed') or p_payment_collected is true then 'collected'::public.payment_status
           else payment_status
         end
   where id = p_order_id;

  -- Finalisation: consume reserved stock once and create commissions
  if v_is_final then
    -- A payment_pending -> payment_confirmed transition must not deduct stock twice.
    if v_prev not in ('delivered', 'payment_pending', 'payment_confirmed') then
      for v_item in select * from public.order_items where order_id = p_order_id loop
        update public.inventory
           set reserved_qty = greatest(0, reserved_qty - v_item.qty),
               updated_at = now()
         where variant_id = v_item.variant_id;
        insert into public.stock_ledger (variant_id, type, qty, order_id, note, created_by)
        values (v_item.variant_id, 'deducted', v_item.qty, p_order_id, 'Deducted on delivery of ' || v_order.order_no, v_actor);
      end loop;
    end if;
    perform public.calculate_commission(p_order_id);
  end if;

  -- Cancellation / rejection: release reserved stock
  if p_status in ('cancelled', 'rejected') then
    for v_item in select * from public.order_items where order_id = p_order_id loop
      update public.inventory
         set available_qty = available_qty + v_item.qty,
             reserved_qty = greatest(0, reserved_qty - v_item.qty),
             updated_at = now()
       where variant_id = v_item.variant_id;
      insert into public.stock_ledger (variant_id, type, qty, order_id, note, created_by)
      values (v_item.variant_id, 'released', v_item.qty, p_order_id,
              'Released on ' || case when p_status = 'rejected' then 'rejection' else 'cancellation' end || ' of ' || v_order.order_no, v_actor);
    end loop;
  end if;

  v_note := coalesce(nullif(trim(p_note), ''),
    case when v_actor_profile.role = 'farmer' and p_status = 'cancelled' then 'Cancellation requested by farmer'
         else 'Status changed from ' || v_prev || ' to ' || p_status end);
  insert into public.order_status_history (order_id, status, changed_by, note)
  values (p_order_id, p_status, v_actor, v_note);

  -- Notifications
  select t.title, t.body into v_title, v_body from (values
    ('under_review', 'Order under review', 'Order ' || v_order.order_no || ' is being reviewed by the branch team.'),
    ('on_hold', 'Order put on hold', 'Order ' || v_order.order_no || ' has been put on hold. The branch team will contact you if needed.'),
    ('accepted', 'Order accepted', 'Order ' || v_order.order_no || ' has been accepted and will move to processing shortly.'),
    ('processing', 'Order is being processed', 'Order ' || v_order.order_no || ' is being packed and processed.'),
    ('ready_for_delivery', 'Order ready for delivery', 'Order ' || v_order.order_no || ' is packed and ready for delivery.'),
    ('out_for_delivery', 'Order out for delivery', 'Order ' || v_order.order_no || ' is out for delivery today. Please keep cash ready for COD payment.'),
    ('delivered', 'Order delivered', 'Order ' || v_order.order_no || ' was delivered successfully. Payment collected in cash.'),
    ('payment_pending', 'Order delivered — payment pending', 'Order ' || v_order.order_no || ' has been delivered. Please pay the COD amount to your Channel Partner.'),
    ('payment_confirmed', 'Payment confirmed', 'COD payment for order ' || v_order.order_no || ' has been collected. Thank you!'),
    ('rejected', 'Order rejected', 'Order ' || v_order.order_no || ' was rejected. Any reserved stock has been released.'),
    ('cancelled', 'Order cancelled', 'Order ' || v_order.order_no || ' has been cancelled. Any reserved stock has been released.')
  ) as t(st, title, body) where t.st = p_status::text;
  if v_title is not null then
    perform public.notify(v_farmer.profile_id, v_title, v_body,
      case when p_status = 'delivered' then 'delivery' when p_status = 'out_for_delivery' then 'delivery' else 'order_status' end);
  end if;

  if p_status = 'payment_pending' and v_order.channel_partner_id is not null then
    perform public.notify(v_order.channel_partner_id, 'COD payment pending',
      'Collect ₹' || v_order.total || ' cash for ' || v_order.order_no || ' and mark it collected.', 'delivery');
  end if;
  if p_status = 'ready_for_delivery' and v_order.channel_partner_id is not null then
    perform public.notify(v_order.channel_partner_id, 'Order ready for delivery',
      v_order.order_no || ' is ready. Please pick it up for delivery.', 'delivery');
  end if;
  if p_status in ('under_review', 'rejected', 'on_hold') and v_order.channel_partner_id is not null and v_order.channel_partner_id <> v_actor then
    perform public.notify(v_order.channel_partner_id, 'Order ' || p_status::text,
      v_order.order_no || ' is now "' || p_status::text || '".', 'order_status');
  end if;

  return jsonb_build_object('order_id', p_order_id, 'order_no', v_order.order_no, 'status', p_status, 'payment_status',
    case when p_status in ('delivered', 'payment_confirmed') or p_payment_collected is true then 'collected' else v_order.payment_status::text end);
end;
$$;


-- ── Attendance ──────────────────────────────────────────────────────────────

create or replace function public.mark_attendance_in(
  p_lat double precision default null,
  p_lng double precision default null,
  p_photo_url text default null,
  p_note text default null,
  p_profile_id uuid default null,
  p_date date default null
) returns public.attendance
language plpgsql security definer set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_profile uuid := coalesce(p_profile_id, auth.uid());
  v_date date := coalesce(p_date, current_date);
  v_row public.attendance;
begin
  if v_actor is null then raise exception 'Not authenticated'; end if;
  if v_profile <> v_actor and not public.is_admin() then
    raise exception 'You can only mark your own attendance';
  end if;
  if not exists (select 1 from public.profiles where id = v_profile and is_active) then
    raise exception 'Profile not found or inactive';
  end if;
  if exists (select 1 from public.attendance where profile_id = v_profile and date = v_date and check_in_at is not null) then
    raise exception 'You have already checked in today';
  end if;

  insert into public.attendance (profile_id, date, check_in_at, check_in_lat, check_in_lng, check_in_photo_url, note)
  values (v_profile, v_date, now(), p_lat, p_lng, p_photo_url, nullif(trim(p_note), ''))
  on conflict (profile_id, date) do update
    set check_in_at = excluded.check_in_at,
        check_in_lat = excluded.check_in_lat,
        check_in_lng = excluded.check_in_lng,
        check_in_photo_url = excluded.check_in_photo_url,
        note = excluded.note
  returning * into v_row;

  perform public.notify(v_profile, 'Attendance checked in', 'Your attendance has been recorded. Have a productive day in the field!', 'attendance');
  return v_row;
end;
$$;

create or replace function public.mark_attendance_out(
  p_profile_id uuid default null,
  p_date date default null
) returns public.attendance
language plpgsql security definer set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_profile uuid := coalesce(p_profile_id, auth.uid());
  v_date date := coalesce(p_date, current_date);
  v_row public.attendance;
begin
  if v_actor is null then raise exception 'Not authenticated'; end if;
  if v_profile <> v_actor and not public.is_admin() then
    raise exception 'You can only mark your own attendance';
  end if;
  select * into v_row from public.attendance where profile_id = v_profile and date = v_date for update;
  if not found or v_row.check_in_at is null then
    raise exception 'Please check in before checking out';
  end if;
  if v_row.check_out_at is not null then
    raise exception 'You have already checked out today';
  end if;
  update public.attendance set check_out_at = now() where id = v_row.id returning * into v_row;
  perform public.notify(v_profile, 'Attendance checked out', 'Your check-out time has been recorded. Thank you for your field work today.', 'attendance');
  return v_row;
end;
$$;

-- ── resolve_query ───────────────────────────────────────────────────────────

create or replace function public.resolve_query(p_query_id uuid, p_note text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_query public.queries;
  v_farmer public.farmers;
  v_name text;
begin
  if v_actor is null then raise exception 'Not authenticated'; end if;
  if public.current_role_name() = 'farmer' or public.current_role_name() is null then
    raise exception 'Farmers cannot update query status';
  end if;
  select * into v_query from public.queries where id = p_query_id for update;
  if not found then raise exception 'Query not found'; end if;
  if not public.staff_handles_village(v_query.village_id) then
    raise exception 'This query is outside your assigned villages';
  end if;
  if v_query.status = 'resolved' then raise exception 'This query is already resolved'; end if;
  if char_length(trim(coalesce(p_note, ''))) < 5 then
    raise exception 'Please add a resolution note (at least 5 characters)';
  end if;

  update public.queries
     set status = 'resolved', resolution_note = trim(p_note), resolved_by = v_actor
   where id = p_query_id;

  select * into v_farmer from public.farmers where id = v_query.farmer_id;
  select full_name into v_name from public.profiles where id = v_actor;
  if v_farmer.profile_id is not null then
    perform public.notify(v_farmer.profile_id, 'Query resolved',
      'Your query "' || v_query.subject || '" was resolved by ' || coalesce(v_name, 'the branch team') || ': ' || trim(p_note), 'query');
  end if;
end;
$$;

-- ── generate_visit_timetable ────────────────────────────────────────────────
-- One village per day, rotating through the agronomist's assigned villages.

create or replace function public.generate_visit_timetable(
  p_agronomist_id uuid,
  p_start_date date default null,
  p_days integer default 14
) returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_start date := coalesce(p_start_date, current_date);
  v_villages uuid[];
  v_count integer;
  v_i integer;
  v_date date;
  v_created integer := 0;
begin
  if v_actor is null then raise exception 'Not authenticated'; end if;
  if v_actor <> p_agronomist_id and not public.is_admin() then
    raise exception 'You can only generate your own timetable';
  end if;
  if not exists (select 1 from public.profiles where id = p_agronomist_id and role = 'agronomist') then
    raise exception 'Selected user is not an agronomist';
  end if;
  select array_agg(village_id order by created_at, village_id) into v_villages
    from public.agronomist_villages where agronomist_id = p_agronomist_id;
  v_count := coalesce(array_length(v_villages, 1), 0);
  if v_count = 0 then return 0; end if;
  if p_days is null or p_days < 1 or p_days > 90 then raise exception 'Days must be between 1 and 90'; end if;

  for v_i in 0 .. p_days - 1 loop
    v_date := v_start + v_i;
    if exists (select 1 from public.visit_schedules where profile_id = p_agronomist_id and scheduled_date = v_date) then
      continue;
    end if;
    insert into public.visit_schedules (profile_id, village_id, scheduled_date, status)
    values (p_agronomist_id, v_villages[(v_i % v_count) + 1], v_date, 'planned');
    v_created := v_created + 1;
  end loop;
  return v_created;
end;
$$;

-- ── set_commission_status ───────────────────────────────────────────────────

create or replace function public.set_commission_status(p_entry_id uuid, p_status public.commission_status)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_entry public.commission_ledger;
  v_order_no text;
begin
  if not public.is_admin() then raise exception 'Only branch admins can update commission status'; end if;
  select * into v_entry from public.commission_ledger where id = p_entry_id for update;
  if not found then raise exception 'Commission entry not found'; end if;
  if v_entry.status = p_status then return; end if;
  if not (
    (v_entry.status = 'pending' and p_status in ('approved', 'received'))
    or (v_entry.status = 'approved' and p_status = 'received')
  ) then
    raise exception 'Commission cannot be moved from % to %', v_entry.status, p_status;
  end if;
  update public.commission_ledger
     set status = p_status,
         settled_at = case when p_status = 'received' then now() else null end
   where id = p_entry_id;
  select order_no into v_order_no from public.orders where id = v_entry.order_id;
  perform public.notify(v_entry.profile_id,
    case when p_status = 'approved' then 'Commission approved' else 'Commission settled' end,
    'Commission of ₹' || v_entry.amount || ' for order ' || coalesce(v_order_no, '') ||
      case when p_status = 'approved' then ' has been approved.' else ' has been marked as received.' end,
    'commission');
end;
$$;

-- ── register_farmer ─────────────────────────────────────────────────────────
-- Used for farmer self-registration (after phone OTP creates an auth user) and
-- for staff-assisted registration. Auto-maps the village's channel partner.

create or replace function public.register_farmer(
  p_full_name text,
  p_phone text,
  p_village_id uuid,
  p_address text,
  p_pincode text,
  p_email text default null,
  p_photo_url text default null,
  p_registered_by uuid default null
) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_actor uuid := coalesce(auth.uid(), p_registered_by);
  v_actor_profile public.profiles;
  v_village public.villages;
  v_profile_id uuid;
  v_farmer_id uuid := gen_random_uuid();
  v_cp uuid;
  v_agro uuid;
  v_is_staff boolean := false;
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_name text := trim(coalesce(p_full_name, ''));
begin
  v_phone := right(v_phone, 10);
  if char_length(v_name) < 2 then raise exception 'Please enter the farmer''s full name'; end if;
  if v_phone !~ '^[6-9][0-9]{9}$' then raise exception 'Enter a valid 10-digit Indian mobile number'; end if;
  select * into v_village from public.villages where id = p_village_id;
  if not found or not v_village.is_active then raise exception 'Please select an active village'; end if;
  if exists (select 1 from public.profiles where phone = v_phone) then
    raise exception 'An account with this mobile number already exists. Please log in instead.';
  end if;

  if v_actor is not null then
    select * into v_actor_profile from public.profiles where id = v_actor;
    if found then
      v_is_staff := v_actor_profile.role in ('channel_partner', 'agronomist', 'admin');
      if v_actor_profile.role = 'channel_partner' and v_village.assigned_channel_partner_id <> v_actor then
        raise exception 'This village is not assigned to you';
      end if;
      if v_actor_profile.role = 'agronomist' and not exists (
        select 1 from public.agronomist_villages where agronomist_id = v_actor and village_id = v_village.id
      ) then
        raise exception 'This village is not in your assigned villages';
      end if;
    end if;
  end if;

  -- Self-registration: attach to the authenticated auth user when possible
  if v_actor is not null and not v_is_staff then
    v_profile_id := v_actor;
  else
    v_profile_id := gen_random_uuid();
  end if;

  insert into public.profiles (id, role, full_name, phone, email, avatar_url, is_active, language)
  values (v_profile_id, 'farmer', v_name, v_phone, nullif(lower(trim(p_email)), ''), p_photo_url, true, 'en')
  on conflict (id) do update
    set role = 'farmer', full_name = excluded.full_name, phone = excluded.phone,
        email = coalesce(excluded.email, public.profiles.email), avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url);

  v_cp := v_village.assigned_channel_partner_id;
  insert into public.farmers (id, profile_id, village_id, channel_partner_id, address, pincode, photo_url, is_active)
  values (v_farmer_id, v_profile_id, v_village.id, v_cp, nullif(trim(p_address), ''), nullif(trim(p_pincode), ''), p_photo_url, true);

  v_agro := (select agronomist_id from public.agronomist_villages where village_id = v_village.id order by created_at limit 1);
  perform public.notify(v_profile_id, 'Welcome to Agri Connect',
    case when v_cp is not null then 'Your farmer profile is active. Your assigned Channel Partner will contact you shortly.' else 'Your farmer profile is active. Browse the marketplace to place your first order.' end,
    'registration');
  if v_is_staff then
    if v_cp is not null then
      perform public.notify(v_cp, 'New farmer registered', v_name || ' registered in ' || v_village.name || '. Please contact them for their first order.', 'registration');
    end if;
    if v_agro is not null and v_agro <> v_cp then
      perform public.notify(v_agro, 'New farmer registered', v_name || ' registered in ' || v_village.name || '.', 'registration');
    end if;
    insert into public.notifications (profile_id, title, body, type)
    select id, 'New farmer registered', v_name || ' (' || v_village.name || ') was registered on the platform.', 'registration'
      from public.profiles where role = 'admin' and is_active;
  end if;

  return jsonb_build_object('profile_id', v_profile_id, 'farmer_id', v_farmer_id, 'channel_partner_id', v_cp, 'village_id', v_village.id);
end;
$$;

-- Allow a small whitelist of internal helper functions to be called by API roles
revoke all on function public.place_order(uuid, public.order_source, jsonb, text, text, uuid) from public;
grant execute on function public.place_order(uuid, public.order_source, jsonb, text, text, uuid) to authenticated;
grant execute on function public.update_order_status(uuid, public.order_status, text, uuid, boolean) to authenticated;
grant execute on function public.calculate_commission(uuid) to authenticated;
grant execute on function public.mark_attendance_in(double precision, double precision, text, text, uuid, date) to authenticated;
grant execute on function public.mark_attendance_out(uuid, date) to authenticated;
grant execute on function public.resolve_query(uuid, text) to authenticated;
grant execute on function public.generate_visit_timetable(uuid, date, integer) to authenticated;
grant execute on function public.set_commission_status(uuid, public.commission_status) to authenticated;
revoke all on function public.register_farmer(text, text, uuid, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.register_farmer(text, text, uuid, text, text, text, text, uuid) to service_role;

-- ============================================================================
-- 3. Row Level Security
-- ============================================================================

-- ============================================================================
-- Row Level Security policies
-- RLS is enabled on every table. Writes that mutate stock/orders/commissions
-- go through SECURITY DEFINER RPCs; the policies below protect direct access.
-- ============================================================================

-- ── Visibility helpers (SECURITY DEFINER so they bypass RLS safely) ─────────

create or replace function public.can_view_profile(p_profile_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select
    p_profile_id = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.profiles p where p.id = p_profile_id and p.role in ('channel_partner', 'agronomist', 'admin'))
    or exists (
      select 1 from public.farmers f
      where f.profile_id = p_profile_id and public.staff_handles_village(f.village_id)
    );
$$;

create or replace function public.can_view_farmer(p_farmer_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select
    public.is_admin()
    or exists (select 1 from public.farmers f where f.id = p_farmer_id and f.profile_id = auth.uid())
    or exists (select 1 from public.farmers f where f.id = p_farmer_id and public.staff_handles_village(f.village_id));
$$;

create or replace function public.can_view_order(p_order_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select
    public.is_admin()
    or exists (
      select 1 from public.orders o
      join public.farmers f on f.id = o.farmer_id
      where o.id = p_order_id
        and (
          f.profile_id = auth.uid()
          or o.channel_partner_id = auth.uid()
          or o.agronomist_id = auth.uid()
          or public.staff_handles_village(o.village_id)
        )
    );
$$;

create or replace function public.can_view_village(p_village_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select
    public.is_admin()
    or public.staff_handles_village(p_village_id)
    or exists (select 1 from public.farmers f where f.village_id = p_village_id and f.profile_id = auth.uid());
$$;

-- ── Enable RLS everywhere ───────────────────────────────────────────────────

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'villages', 'agronomist_villages', 'farmers', 'farmer_crops',
    'categories', 'brands', 'products', 'product_variants', 'product_crops', 'product_pests', 'product_diseases',
    'inventory', 'stock_ledger', 'orders', 'order_items', 'order_status_history',
    'commission_rules', 'commission_ledger', 'attendance', 'visit_schedules', 'visit_reports',
    'crops', 'crop_stages', 'crop_problems', 'crop_solutions', 'queries', 'consultations', 'notifications'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ── Profiles ────────────────────────────────────────────────────────────────

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (public.can_view_profile(id));

drop policy if exists profiles_insert_self on public.profiles;
drop policy if exists profiles_insert_admin on public.profiles;
create policy profiles_insert_admin on public.profiles for insert to authenticated
  with check (public.is_admin());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

drop policy if exists profiles_delete_admin on public.profiles;
create policy profiles_delete_admin on public.profiles for delete to authenticated
  using (public.is_admin());

-- Non-admins cannot escalate their role or reactivate themselves.
create or replace function public.guard_profile_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.role := old.role;
    new.is_active := old.is_active;
    new.phone := old.phone;
    new.email := old.email;
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_guard_update on public.profiles;
create trigger profiles_guard_update before update on public.profiles
  for each row execute function public.guard_profile_update();

-- ── Villages & mapping ──────────────────────────────────────────────────────

drop policy if exists villages_select on public.villages;
create policy villages_select on public.villages for select to anon, authenticated using (true);
drop policy if exists villages_admin_write on public.villages;
create policy villages_admin_write on public.villages for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists agronomist_villages_select on public.agronomist_villages;
create policy agronomist_villages_select on public.agronomist_villages for select to authenticated using (true);
drop policy if exists agronomist_villages_admin_write on public.agronomist_villages;
create policy agronomist_villages_admin_write on public.agronomist_villages for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ── Farmers ─────────────────────────────────────────────────────────────────

drop policy if exists farmers_select on public.farmers;
create policy farmers_select on public.farmers for select to authenticated
  using (public.can_view_farmer(id) or channel_partner_id = auth.uid());

drop policy if exists farmers_insert on public.farmers;
create policy farmers_insert on public.farmers for insert to authenticated
  with check (public.is_admin() or (public.staff_handles_village(village_id) and channel_partner_id is not distinct from (select assigned_channel_partner_id from public.villages where id = village_id)));

drop policy if exists farmers_update on public.farmers;
create policy farmers_update on public.farmers for update to authenticated
  using (public.is_admin() or channel_partner_id = auth.uid())
  with check (public.is_admin() or channel_partner_id = auth.uid());

drop policy if exists farmers_delete on public.farmers;
create policy farmers_delete on public.farmers for delete to authenticated using (public.is_admin());

drop policy if exists farmer_crops_select on public.farmer_crops;
create policy farmer_crops_select on public.farmer_crops for select to authenticated
  using (public.can_view_farmer(farmer_id));
drop policy if exists farmer_crops_admin_write on public.farmer_crops;
create policy farmer_crops_admin_write on public.farmer_crops for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ── Catalog & crop calendar (public read, admin write) ──────────────────────

do $$
declare
  t text;
begin
  foreach t in array array[
    'categories', 'brands', 'products', 'product_variants', 'product_crops', 'product_pests', 'product_diseases',
    'crops', 'crop_stages', 'crop_problems', 'crop_solutions', 'commission_rules'
  ] loop
    execute format('drop policy if exists %I_select on public.%I', t, t);
    execute format('create policy %I_select on public.%I for select to anon, authenticated using (true)', t, t);
    execute format('drop policy if exists %I_admin_write on public.%I', t, t);
    execute format('create policy %I_admin_write on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t, t);
  end loop;
end $$;

-- ── Inventory & ledger ──────────────────────────────────────────────────────

drop policy if exists inventory_select on public.inventory;
create policy inventory_select on public.inventory for select to authenticated using (true);
drop policy if exists inventory_admin_write on public.inventory;
create policy inventory_admin_write on public.inventory for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists stock_ledger_select on public.stock_ledger;
create policy stock_ledger_select on public.stock_ledger for select to authenticated using (public.is_admin());
drop policy if exists stock_ledger_admin_insert on public.stock_ledger;
create policy stock_ledger_admin_insert on public.stock_ledger for insert to authenticated with check (public.is_admin());

-- ── Orders ──────────────────────────────────────────────────────────────────

drop policy if exists orders_select on public.orders;
create policy orders_select on public.orders for select to authenticated
  using (public.can_view_order(id));

drop policy if exists order_items_select on public.order_items;
create policy order_items_select on public.order_items for select to authenticated
  using (public.can_view_order(order_id));

drop policy if exists order_history_select on public.order_status_history;
create policy order_status_history_select on public.order_status_history for select to authenticated
  using (public.can_view_order(order_id));

-- Orders, items and history are only written through place_order / update_order_status.

-- ── Commissions ─────────────────────────────────────────────────────────────

drop policy if exists commission_ledger_select on public.commission_ledger;
create policy commission_ledger_select on public.commission_ledger for select to authenticated
  using (profile_id = auth.uid() or public.is_admin());
drop policy if exists commission_ledger_admin_update on public.commission_ledger;
create policy commission_ledger_admin_update on public.commission_ledger for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ── Attendance & visits ─────────────────────────────────────────────────────

drop policy if exists attendance_select on public.attendance;
create policy attendance_select on public.attendance for select to authenticated
  using (profile_id = auth.uid() or public.is_admin());

drop policy if exists visit_schedules_select on public.visit_schedules;
create policy visit_schedules_select on public.visit_schedules for select to authenticated
  using (profile_id = auth.uid() or public.is_admin() or public.can_view_village(village_id));
drop policy if exists visit_schedules_staff_write on public.visit_schedules;
create policy visit_schedules_staff_write on public.visit_schedules for insert to authenticated
  with check (public.is_admin() or profile_id = auth.uid());
drop policy if exists visit_schedules_staff_update on public.visit_schedules;
create policy visit_schedules_staff_update on public.visit_schedules for update to authenticated
  using (public.is_admin() or profile_id = auth.uid())
  with check (public.is_admin() or profile_id = auth.uid());

drop policy if exists visit_reports_select on public.visit_reports;
create policy visit_reports_select on public.visit_reports for select to authenticated
  using (profile_id = auth.uid() or public.is_admin() or public.staff_handles_village(village_id));
drop policy if exists visit_reports_staff_insert on public.visit_reports;
create policy visit_reports_staff_insert on public.visit_reports for insert to authenticated
  with check (public.is_admin() or (profile_id = auth.uid() and public.staff_handles_village(village_id)));
drop policy if exists visit_reports_staff_update on public.visit_reports;
create policy visit_reports_staff_update on public.visit_reports for update to authenticated
  using (profile_id = auth.uid() or public.is_admin())
  with check (profile_id = auth.uid() or public.is_admin());

-- ── Queries & consultations ─────────────────────────────────────────────────

drop policy if exists queries_select on public.queries;
create policy queries_select on public.queries for select to authenticated
  using (
    public.is_admin()
    or exists (select 1 from public.farmers f where f.id = farmer_id and f.profile_id = auth.uid())
    or public.staff_handles_village(village_id)
  );
drop policy if exists queries_insert on public.queries;
create policy queries_insert on public.queries for insert to authenticated
  with check (
    public.is_admin()
    or exists (select 1 from public.farmers f where f.id = farmer_id and f.profile_id = auth.uid())
    or public.staff_handles_village(village_id)
  );
drop policy if exists queries_staff_update on public.queries;
create policy queries_staff_update on public.queries for update to authenticated
  using (public.is_admin() or (public.current_role_name() <> 'farmer' and public.staff_handles_village(village_id)))
  with check (public.is_admin() or (public.current_role_name() <> 'farmer' and public.staff_handles_village(village_id)));

drop policy if exists consultations_select on public.consultations;
create policy consultations_select on public.consultations for select to authenticated
  using (
    public.is_admin()
    or assigned_agronomist_id = auth.uid()
    or public.can_view_farmer(farmer_id)
  );
drop policy if exists consultations_insert on public.consultations;
create policy consultations_insert on public.consultations for insert to authenticated
  with check (
    public.is_admin()
    or exists (select 1 from public.farmers f where f.id = farmer_id and f.profile_id = auth.uid())
    or public.can_view_farmer(farmer_id)
  );
drop policy if exists consultations_staff_update on public.consultations;
create policy consultations_staff_update on public.consultations for update to authenticated
  using (public.is_admin() or assigned_agronomist_id = auth.uid() or (public.current_role_name() = 'agronomist' and public.can_view_farmer(farmer_id)))
  with check (public.is_admin() or assigned_agronomist_id = auth.uid() or (public.current_role_name() = 'agronomist' and public.can_view_farmer(farmer_id)));

-- ── Notifications ───────────────────────────────────────────────────────────

drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications for select to authenticated
  using (profile_id = auth.uid() or public.is_admin());
drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications for update to authenticated
  using (profile_id = auth.uid() or public.is_admin())
  with check (profile_id = auth.uid() or public.is_admin());
drop policy if exists notifications_admin_insert on public.notifications;
create policy notifications_admin_insert on public.notifications for insert to authenticated
  with check (public.is_admin());

-- ============================================================================
-- 4. Reporting views
-- ============================================================================

create or replace view public.order_summary
with (security_invoker = true) as
select
  o.id as order_id,
  o.order_no,
  o.source::text as source,
  o.status::text as status,
  o.payment_status::text as payment_status,
  fp.full_name as farmer_name,
  v.name as village_name,
  pp.full_name as placed_by_name,
  cp.full_name as channel_partner_name,
  ag.full_name as agronomist_name,
  coalesce(i.item_count, 0)::int as item_count,
  coalesce(i.total_qty, 0)::int as total_qty,
  o.subtotal,
  o.discount,
  o.total,
  o.is_on_hold,
  o.created_at
from public.orders o
join public.farmers f on f.id = o.farmer_id
join public.profiles fp on fp.id = f.profile_id
left join public.villages v on v.id = o.village_id
left join public.profiles pp on pp.id = o.placed_by_profile_id
left join public.profiles cp on cp.id = o.channel_partner_id
left join public.profiles ag on ag.id = o.agronomist_id
left join (
  select order_id, count(*) as item_count, sum(qty) as total_qty
  from public.order_items group by order_id
) i on i.order_id = o.id;



create or replace view public.inventory_status
with (security_invoker = true) as
select
  pv.id as variant_id,
  pr.id as product_id,
  pr.name as product_name,
  c.name as category_name,
  b.name as brand_name,
  pv.pack_size,
  pv.price,
  i.available_qty,
  i.reserved_qty,
  i.low_stock_threshold,
  case
    when i.available_qty <= 0 then 'out_of_stock'
    when i.available_qty <= i.low_stock_threshold then 'low_stock'
    else 'in_stock'
  end as stock_status,
  (i.available_qty * pv.price)::numeric(12, 2) as stock_value,
  (pv.is_active and pr.is_active) as is_active,
  i.id as inventory_id,
  (pr.images ->> 0) as image_url
from public.inventory i
join public.product_variants pv on pv.id = i.variant_id
join public.products pr on pr.id = pv.product_id
left join public.categories c on c.id = pr.category_id
left join public.brands b on b.id = pr.brand_id;


create or replace view public.visit_summary
with (security_invoker = true) as
select
  vr.id as report_id,
  vr.profile_id,
  p.full_name,
  p.role::text as role,
  vr.village_id,
  coalesce(v.name, 'Unknown village') as village_name,
  vr.visit_date,
  vr.farmers_contacted,
  vr.new_registrations,
  vr.orders_generated,
  vr.product_discussions,
  vr.feedback,
  vr.issues,
  vr.created_at
from public.visit_reports vr
join public.profiles p on p.id = vr.profile_id
left join public.villages v on v.id = vr.village_id;


grant select on public.order_summary, public.inventory_status, public.visit_summary to authenticated;

-- ============================================================================
-- 5. Extra indexes (performance pass)
-- ============================================================================

create index if not exists queries_created_idx on public.queries (created_at desc);
create index if not exists queries_status_created_idx on public.queries (status, created_at desc);
create index if not exists consultations_status_preferred_idx on public.consultations (status, preferred_date);
create index if not exists consultations_preferred_date_idx on public.consultations (preferred_date);
create index if not exists visit_schedules_date_idx on public.visit_schedules (scheduled_date);
create index if not exists orders_village_created_idx on public.orders (village_id, created_at desc);

-- ============================================================================
-- 6. Storage buckets and policies
-- ============================================================================

-- ============================================================================
-- Storage buckets and policies
--   product-images : public read, admin writes (catalog imagery)
--   avatars        : public read, users manage files in their own folder
--   visit-photos   : private, field staff manage files in their own folder
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-images', 'product-images', true, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
  ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp']),
  ('visit-photos', 'visit-photos', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Public read for catalog & avatar buckets
drop policy if exists "agriconnect_public_read" on storage.objects;
create policy "agriconnect_public_read" on storage.objects for select
  using (bucket_id in ('product-images', 'avatars'));

-- Authenticated staff can read visit photos (they are shared internally)
drop policy if exists "agriconnect_visit_photos_read" on storage.objects;
create policy "agriconnect_visit_photos_read" on storage.objects for select to authenticated
  using (bucket_id = 'visit-photos');

-- Users upload into a folder named after their auth uid: <uid>/<file>
drop policy if exists "agriconnect_user_upload" on storage.objects;
create policy "agriconnect_user_upload" on storage.objects for insert to authenticated
  with check (
    bucket_id in ('avatars', 'visit-photos')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "agriconnect_admin_upload" on storage.objects;
create policy "agriconnect_admin_upload" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin' and p.is_active)
  );

drop policy if exists "agriconnect_user_manage_own" on storage.objects;
create policy "agriconnect_user_manage_own" on storage.objects for update to authenticated
  using (
    bucket_id in ('avatars', 'visit-photos') and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "agriconnect_user_delete_own" on storage.objects;
create policy "agriconnect_user_delete_own" on storage.objects for delete to authenticated
  using (
    (bucket_id in ('avatars', 'visit-photos') and (storage.foldername(name))[1] = auth.uid()::text)
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin' and p.is_active)
  );

-- Ask PostgREST to reload its schema cache.
notify pgrst, 'reload schema';
