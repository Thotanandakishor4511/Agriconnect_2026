-- ============================================================================
-- AgriConnect · 0002 Functions, triggers and RPCs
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
language plpgsql security definer set search_path = public
as $$
declare
  v_role public.user_role;
  v_name text;
  v_phone text;
begin
  begin
    v_role := coalesce((new.raw_user_meta_data ->> 'role')::public.user_role, 'farmer');
  exception when others then
    v_role := 'farmer';
  end;
  v_name := coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(coalesce(new.email, 'User'), '@', 1));
  v_phone := coalesce(new.raw_user_meta_data ->> 'phone', nullif(new.phone, ''), '9' || lpad((abs(hashtext(new.id::text)) % 1000000000)::text, 9, '0'));

  insert into public.profiles (id, role, full_name, phone, email, is_active)
  values (new.id, v_role, v_name, v_phone, new.email, true)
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
  perform public.notify(v_profile_id, 'Welcome to AgriConnect',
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
grant execute on function public.register_farmer(text, text, uuid, text, text, text, text, uuid) to anon, authenticated;
