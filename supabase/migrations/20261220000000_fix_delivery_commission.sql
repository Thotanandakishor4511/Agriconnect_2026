-- Fix: update order status BEFORE calculating commissions on delivery.
-- Also avoid deducting stock twice on payment_pending -> payment_confirmed.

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

