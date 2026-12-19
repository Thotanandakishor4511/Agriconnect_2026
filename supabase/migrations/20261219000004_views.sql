-- ============================================================================
-- AgriConnect · 0004 Reporting views
-- Views use security_invoker so RLS on the underlying tables still applies.
-- ============================================================================

create or replace function public.season_start()
returns timestamptz
language sql stable
as $$
  select case
    when extract(month from current_date) between 4 and 9
      then make_timestamptz(extract(year from current_date)::int, 4, 1, 0, 0, 0)
    when extract(month from current_date) between 10 and 12
      then make_timestamptz(extract(year from current_date)::int, 10, 1, 0, 0, 0)
    when extract(month from current_date) in (1, 2)
      then make_timestamptz(extract(year from current_date)::int - 1, 10, 1, 0, 0, 0)
    else make_timestamptz(extract(year from current_date)::int, 3, 1, 0, 0, 0)
  end;
$$;

-- 1. Farmer summary ──────────────────────────────────────────────────────────
create or replace view public.farmer_summary
with (security_invoker = true) as
select
  f.id as farmer_id,
  p.full_name as farmer_name,
  p.phone,
  f.village_id,
  v.name as village_name,
  v.district,
  coalesce(f.channel_partner_id, v.assigned_channel_partner_id) as channel_partner_id,
  cp.full_name as channel_partner_name,
  (
    select ag.full_name
    from public.agronomist_villages av
    join public.profiles ag on ag.id = av.agronomist_id
    where av.village_id = f.village_id
    order by av.created_at
    limit 1
  ) as agronomist_name,
  f.address,
  (f.is_active and p.is_active) as is_active,
  (select count(*)::int from public.orders o where o.farmer_id = f.id and o.status not in ('cancelled', 'rejected')) as total_orders,
  (select count(*)::int from public.orders o where o.farmer_id = f.id and o.status in ('delivered', 'payment_confirmed')) as delivered_orders,
  (select count(*)::int from public.orders o where o.farmer_id = f.id and o.status = 'cancelled') as cancelled_orders,
  coalesce((
    select sum(o.total) from public.orders o
    where o.farmer_id = f.id and o.status in ('delivered', 'payment_confirmed', 'payment_pending')
  ), 0)::numeric(12, 2) as total_spent,
  (select max(o.created_at) from public.orders o where o.farmer_id = f.id and o.status not in ('cancelled', 'rejected')) as last_order_at,
  (select count(*)::int from public.orders o where o.farmer_id = f.id and o.status not in ('cancelled', 'rejected') and o.created_at >= public.season_start()) as orders_this_season,
  p.created_at as registered_at
from public.farmers f
join public.profiles p on p.id = f.profile_id
join public.villages v on v.id = f.village_id
left join public.profiles cp on cp.id = coalesce(f.channel_partner_id, v.assigned_channel_partner_id);

-- 2. Order summary ───────────────────────────────────────────────────────────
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

-- 3. Sales by product (delivered sales) ──────────────────────────────────────
create or replace view public.sales_by_product
with (security_invoker = true) as
select
  pr.id as product_id,
  pr.name as product_name,
  c.name as category_name,
  b.name as brand_name,
  pv.pack_size,
  pv.id as variant_id,
  sum(oi.qty)::int as qty_sold,
  sum(oi.line_total)::numeric(12, 2) as gross_sales,
  count(distinct o.id)::int as orders_count
from public.order_items oi
join public.orders o on o.id = oi.order_id
join public.product_variants pv on pv.id = oi.variant_id
join public.products pr on pr.id = pv.product_id
left join public.categories c on c.id = pr.category_id
left join public.brands b on b.id = pr.brand_id
where o.status in ('delivered', 'payment_confirmed', 'payment_pending')
group by pr.id, pr.name, c.name, b.name, pv.pack_size, pv.id;

-- 4. Channel partner performance ─────────────────────────────────────────────
create or replace view public.cp_performance
with (security_invoker = true) as
select
  p.id as profile_id,
  p.full_name,
  p.phone,
  p.email,
  p.is_active,
  (select count(*)::int from public.villages v where v.assigned_channel_partner_id = p.id) as villages_assigned,
  (select count(*)::int from public.farmers f where f.channel_partner_id = p.id) as farmers_count,
  (select count(*)::int from public.farmers f join public.profiles fp on fp.id = f.profile_id where f.channel_partner_id = p.id and f.is_active and fp.is_active) as farmers_active,
  (select count(*)::int from public.orders o where o.channel_partner_id = p.id) as orders_count,
  (select count(*)::int from public.orders o where o.channel_partner_id = p.id and o.status in ('delivered', 'payment_confirmed')) as delivered_orders,
  coalesce((select sum(o.total) from public.orders o where o.channel_partner_id = p.id and o.status in ('delivered', 'payment_confirmed', 'payment_pending')), 0)::numeric(12, 2) as sales_value,
  coalesce((select sum(cl.amount) from public.commission_ledger cl where cl.profile_id = p.id), 0)::numeric(12, 2) as commission_earned,
  coalesce((select sum(cl.amount) from public.commission_ledger cl where cl.profile_id = p.id and cl.status = 'received'), 0)::numeric(12, 2) as commission_received,
  coalesce((select sum(cl.amount) from public.commission_ledger cl where cl.profile_id = p.id and cl.status = 'pending'), 0)::numeric(12, 2) as commission_pending
from public.profiles p
where p.role = 'channel_partner';

-- 5. Agronomist performance ──────────────────────────────────────────────────
create or replace view public.agronomist_performance
with (security_invoker = true) as
select
  p.id as profile_id,
  p.full_name,
  p.phone,
  p.is_active,
  (select count(*)::int from public.agronomist_villages av where av.agronomist_id = p.id) as villages_assigned,
  (select count(*)::int from public.farmers f where f.village_id in (select av.village_id from public.agronomist_villages av where av.agronomist_id = p.id)) as farmers_count,
  (select count(*)::int from public.orders o where o.village_id in (select av.village_id from public.agronomist_villages av where av.agronomist_id = p.id)) as orders_count,
  (select count(*)::int from public.orders o where o.status in ('delivered', 'payment_confirmed') and o.village_id in (select av.village_id from public.agronomist_villages av where av.agronomist_id = p.id)) as delivered_orders,
  coalesce((select sum(o.total) from public.orders o where o.status in ('delivered', 'payment_confirmed', 'payment_pending') and o.village_id in (select av.village_id from public.agronomist_villages av where av.agronomist_id = p.id)), 0)::numeric(12, 2) as sales_value,
  (select count(*)::int from public.visit_schedules vs where vs.profile_id = p.id and vs.status = 'planned') as visits_planned,
  (select count(*)::int from public.visit_schedules vs where vs.profile_id = p.id and vs.status = 'completed') as visits_completed,
  (select count(*)::int from public.visit_reports vr where vr.profile_id = p.id) as reports_submitted,
  coalesce((select sum(vr.farmers_contacted) from public.visit_reports vr where vr.profile_id = p.id), 0)::int as farmers_contacted,
  (select count(*)::int from public.queries q where q.resolved_by = p.id and q.status = 'resolved') as queries_resolved,
  coalesce((select sum(cl.amount) from public.commission_ledger cl where cl.profile_id = p.id), 0)::numeric(12, 2) as commission_earned,
  coalesce((select sum(cl.amount) from public.commission_ledger cl where cl.profile_id = p.id and cl.status = 'received'), 0)::numeric(12, 2) as commission_received
from public.profiles p
where p.role = 'agronomist';

-- 6. Inventory status ────────────────────────────────────────────────────────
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
  (pv.is_active and pr.is_active) as is_active
from public.inventory i
join public.product_variants pv on pv.id = i.variant_id
join public.products pr on pr.id = pv.product_id
left join public.categories c on c.id = pr.category_id
left join public.brands b on b.id = pr.brand_id;

-- 7. Commission summary ──────────────────────────────────────────────────────
create or replace view public.commission_summary
with (security_invoker = true) as
select
  p.id as profile_id,
  p.full_name,
  p.role::text as role,
  count(cl.id)::int as entries_count,
  coalesce(sum(cl.amount), 0)::numeric(12, 2) as earned,
  coalesce(sum(cl.amount) filter (where cl.status = 'pending'), 0)::numeric(12, 2) as pending,
  coalesce(sum(cl.amount) filter (where cl.status = 'approved'), 0)::numeric(12, 2) as approved,
  coalesce(sum(cl.amount) filter (where cl.status = 'received'), 0)::numeric(12, 2) as received,
  coalesce(sum(cl.amount) filter (where cl.status <> 'received'), 0)::numeric(12, 2) as balance
from public.profiles p
left join public.commission_ledger cl on cl.profile_id = p.id
where p.role in ('channel_partner', 'agronomist')
group by p.id, p.full_name, p.role;

-- 8. Attendance summary (monthly) ────────────────────────────────────────────
create or replace view public.attendance_summary
with (security_invoker = true) as
select
  a.profile_id,
  p.full_name,
  p.role::text as role,
  to_char(a.date, 'YYYY-MM') as month,
  count(*) filter (where a.check_in_at is not null)::int as days_present,
  count(*) filter (where a.check_out_at is not null)::int as days_checked_out,
  round(avg(extract(epoch from (a.check_out_at - a.check_in_at)) / 3600.0) filter (where a.check_out_at is not null), 2) as avg_hours
from public.attendance a
join public.profiles p on p.id = a.profile_id
where p.role in ('channel_partner', 'agronomist')
group by a.profile_id, p.full_name, p.role, to_char(a.date, 'YYYY-MM');

-- 9. Visit summary ───────────────────────────────────────────────────────────
create or replace view public.visit_summary
with (security_invoker = true) as
select
  vr.id as report_id,
  vr.profile_id,
  p.full_name,
  vr.role::text as role,
  vr.village_id,
  v.name as village_name,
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
join public.villages v on v.id = vr.village_id;

grant select on public.farmer_summary, public.order_summary, public.sales_by_product, public.cp_performance,
  public.agronomist_performance, public.inventory_status, public.commission_summary, public.attendance_summary,
  public.visit_summary to authenticated;
