-- ============================================================================
-- AgriConnect · 2026-12-21 Performance pass
-- 1. Extend inventory_status with the identifiers/display fields used by the
--    inventory screen (all original columns stay in the same order).
-- 2. Add targeted indexes for newer list ordering/filtering queries.
--
-- RLS policy/helper functions are intentionally unchanged here: measure real
-- query plans before changing security-sensitive policies.
-- ============================================================================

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

grant select on public.inventory_status to authenticated;

-- Keep visit_summary's role/name semantics identical to the app's enrichment:
-- prefer the current profile role and tolerate a missing village row.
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

grant select on public.visit_summary to authenticated;

-- Newest-first global query/consultation screens.
create index if not exists queries_created_idx on public.queries (created_at desc);
create index if not exists queries_status_created_idx on public.queries (status, created_at desc);
create index if not exists consultations_status_preferred_idx on public.consultations (status, preferred_date);
create index if not exists consultations_preferred_date_idx on public.consultations (preferred_date);

-- Visit schedule date queries and agronomist village order rollups.
create index if not exists visit_schedules_date_idx on public.visit_schedules (scheduled_date);
create index if not exists orders_village_created_idx on public.orders (village_id, created_at desc);
