-- ============================================================================
-- Scalability & concurrency hardening for 100k+ active users:
--   1. Deterministic inventory lock order in `place_order` (prevents deadlocks)
--   2. Trigram (`pg_trgm`) + composite indexes for fast search & pagination
--   3. Postgres-side dashboard aggregation RPC (`get_admin_dashboard_summary`)
-- ============================================================================

create extension if not exists pg_trgm;

-- ── 1. Trigram & composite indexes ──────────────────────────────────────────

create index if not exists profiles_full_name_trgm_idx on public.profiles using gin (full_name gin_trgm_ops);
create index if not exists profiles_phone_trgm_idx on public.profiles using gin (phone gin_trgm_ops);
create index if not exists orders_order_no_trgm_idx on public.orders using gin (order_no gin_trgm_ops);
create index if not exists queries_subject_trgm_idx on public.queries using gin (subject gin_trgm_ops);

create index if not exists orders_status_created_idx on public.orders (status, created_at desc);
create index if not exists orders_cp_created_idx on public.orders (channel_partner_id, created_at desc);
create index if not exists orders_farmer_created_idx on public.orders (farmer_id, created_at desc);
create index if not exists farmers_active_village_idx on public.farmers (is_active, village_id);
create index if not exists commission_ledger_status_created_idx on public.commission_ledger (status, created_at desc);
create index if not exists notifications_profile_created_idx on public.notifications (profile_id, created_at desc);

-- ── 2. Deadlock-free `place_order` (deterministic variant_id lock order) ────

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
  v_item record;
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

  -- Pass 1: validate and lock inventory in deterministic variant_id order to prevent deadlocks
  for v_item in
    select
      (it ->> 'variantId')::uuid as variant_id,
      sum((it ->> 'qty')::integer)::integer as qty
    from jsonb_array_elements(p_items) it
    group by (it ->> 'variantId')::uuid
    order by (it ->> 'variantId')::uuid
  loop
    v_qty := v_item.qty;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Quantity must be a positive whole number';
    end if;
    select * into v_variant from public.product_variants where id = v_item.variant_id;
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

  -- Pass 3: snapshot lines, reserve stock, write ledger (aggregated by variant_id)
  for v_item in
    select
      (it ->> 'variantId')::uuid as variant_id,
      sum((it ->> 'qty')::integer)::integer as qty
    from jsonb_array_elements(p_items) it
    group by (it ->> 'variantId')::uuid
    order by (it ->> 'variantId')::uuid
  loop
    v_qty := v_item.qty;
    select * into v_variant from public.product_variants where id = v_item.variant_id;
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

-- ── 3. Postgres-aggregated Admin Dashboard RPC ──────────────────────────────

create or replace function public.get_admin_dashboard_summary()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_month_start timestamptz := date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  v_kpis jsonb;
  v_orders_by_status jsonb;
  v_sales_by_month jsonb;
  v_sales_by_category jsonb;
  v_sales_by_source jsonb;
  v_top_products jsonb;
  v_today_attendance jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only branch admins can access admin dashboard summary';
  end if;

  select jsonb_build_object(
    'total_farmers', (select count(*) from public.farmers),
    'active_farmers', (
      select count(*) from public.farmers f
      join public.profiles p on p.id = f.profile_id
      where f.is_active and p.is_active
    ),
    'total_orders', (select count(*) from public.orders),
    'orders_this_month', (select count(*) from public.orders where created_at >= v_month_start),
    'revenue_total', (
      select coalesce(round(sum(total), 2), 0) from public.orders
      where status in ('delivered', 'payment_confirmed', 'payment_pending')
    ),
    'revenue_this_month', (
      select coalesce(round(sum(total), 2), 0) from public.orders
      where created_at >= v_month_start and status in ('delivered', 'payment_confirmed', 'payment_pending')
    ),
    'pending_orders', (
      select count(*) from public.orders
      where status in ('new', 'under_review', 'on_hold', 'accepted', 'processing', 'ready_for_delivery', 'out_for_delivery')
    ),
    'cod_pending_amount', (
      select coalesce(round(sum(total), 2), 0) from public.orders
      where status in ('delivered', 'payment_confirmed', 'payment_pending') and payment_status = 'pending'
    ),
    'low_stock_count', (select count(*) from public.inventory_status where is_active and stock_status = 'low_stock'),
    'out_of_stock_count', (select count(*) from public.inventory_status where is_active and stock_status = 'out_of_stock'),
    'open_queries', (select count(*) from public.queries where status <> 'resolved'),
    'total_commission_paid', (
      select coalesce(round(sum(amount), 2), 0) from public.commission_ledger where status = 'received'
    ),
    'pending_commission', (
      select coalesce(round(sum(amount), 2), 0) from public.commission_ledger where status <> 'received'
    ),
    'active_channel_partners', (select count(*) from public.profiles where role = 'channel_partner' and is_active),
    'active_agronomists', (select count(*) from public.profiles where role = 'agronomist' and is_active),
    'villages_covered', (select count(*) from public.villages where is_active)
  ) into v_kpis;

  select coalesce(jsonb_agg(jsonb_build_object('status', status, 'count', cnt)), '[]'::jsonb)
  into v_orders_by_status
  from (
    select status::text as status, count(*)::int as cnt
    from public.orders
    group by status
    having count(*) > 0
  ) s;

  select coalesce(jsonb_agg(jsonb_build_object(
    'month', to_char(m.month_start, 'Mon YY'),
    'orders', coalesce(agg.orders_cnt, 0),
    'sales', coalesce(agg.sales_sum, 0)
  ) order by m.month_start), '[]'::jsonb)
  into v_sales_by_month
  from (
    select generate_series(
      date_trunc('month', now() at time zone 'Asia/Kolkata') - interval '5 months',
      date_trunc('month', now() at time zone 'Asia/Kolkata'),
      interval '1 month'
    ) as month_start
  ) m
  left join (
    select
      date_trunc('month', created_at at time zone 'Asia/Kolkata') as m_start,
      count(*)::int as orders_cnt,
      coalesce(round(sum(case when status in ('delivered', 'payment_confirmed', 'payment_pending') then total else 0 end), 2), 0) as sales_sum
    from public.orders
    where created_at >= (date_trunc('month', now() at time zone 'Asia/Kolkata') - interval '5 months') at time zone 'Asia/Kolkata'
    group by 1
  ) agg on agg.m_start = m.month_start;

  select coalesce(jsonb_agg(jsonb_build_object('category', cat_name, 'sales', sales) order by sales desc), '[]'::jsonb)
  into v_sales_by_category
  from (
    select coalesce(c.name, 'Other') as cat_name, coalesce(round(sum(oi.line_total), 2), 0) as sales
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    left join public.product_variants pv on pv.id = oi.variant_id
    left join public.products p on p.id = pv.product_id
    left join public.categories c on c.id = p.category_id
    where o.status in ('delivered', 'payment_confirmed', 'payment_pending')
    group by 1
  ) cat;

  select coalesce(jsonb_agg(jsonb_build_object(
    'source', src.source,
    'count', coalesce(agg.cnt, 0),
    'sales', coalesce(agg.sales, 0)
  )), '[]'::jsonb)
  into v_sales_by_source
  from (values ('farmer'), ('channel_partner'), ('agronomist')) as src(source)
  left join (
    select
      source::text as source,
      count(*)::int as cnt,
      coalesce(round(sum(case when status in ('delivered', 'payment_confirmed', 'payment_pending') then total else 0 end), 2), 0) as sales
    from public.orders
    group by source
  ) agg on agg.source = src.source;

  select coalesce(jsonb_agg(jsonb_build_object('product_name', product_name, 'qty', qty, 'sales', sales)), '[]'::jsonb)
  into v_top_products
  from (
    select oi.product_name, sum(oi.qty)::int as qty, round(sum(oi.line_total), 2) as sales
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    where o.status in ('delivered', 'payment_confirmed', 'payment_pending')
    group by oi.product_name
    order by sales desc
    limit 5
  ) tp;

  select jsonb_build_object(
    'checked_in', (select count(distinct profile_id)::int from public.attendance where date = v_today and check_in_at is not null),
    'total_staff', (select count(*)::int from public.profiles where role in ('channel_partner', 'agronomist') and is_active)
  ) into v_today_attendance;

  return jsonb_build_object(
    'kpis', v_kpis,
    'orders_by_status', v_orders_by_status,
    'sales_by_month', v_sales_by_month,
    'sales_by_category', v_sales_by_category,
    'sales_by_source', v_sales_by_source,
    'top_products', v_top_products,
    'today_attendance', v_today_attendance
  );
end;
$$;

grant execute on function public.get_admin_dashboard_summary() to authenticated;
