-- ============================================================================
-- AgriConnect · 0003 Row Level Security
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
create policy profiles_insert_self on public.profiles for insert to authenticated
  with check (id = auth.uid() or public.is_admin());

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
