-- ============================================================================
-- Harden direct Supabase Auth profile creation and profile inserts
-- ----------------------------------------------------------------------------
-- Public clients must never be able to choose a privileged role during a
-- direct Supabase Auth sign-up. Edge Functions create staff/farmer logins with
-- the service role and `skip_profile: true`, then insert the intended profile
-- themselves; direct sign-ups always start as farmers.
--
-- Direct client inserts into public.profiles are also disabled for non-admins.
-- ============================================================================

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

-- Public sign-up/profile creation happens through trusted Edge Functions
-- (service role) or the auth trigger above. Authenticated clients can no
-- longer insert arbitrary profile rows; only branch admins may insert.
drop policy if exists profiles_insert_self on public.profiles;
drop policy if exists profiles_insert_admin on public.profiles;
create policy profiles_insert_admin on public.profiles for insert to authenticated
  with check (public.is_admin());
