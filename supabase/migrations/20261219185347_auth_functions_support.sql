-- ============================================================================
-- Auth support for Edge Functions
-- ----------------------------------------------------------------------------
-- Auth users provisioned through the service role (admin/self/staff
-- registration Edge Functions) pass `skip_profile: true` in their user
-- metadata so the trigger does not insert a placeholder profile before the
-- Edge Function creates the role-specific profile/farmer rows. Direct
-- Supabase Auth sign-ups (e.g. created from the Supabase Dashboard) keep the
-- original behaviour and get a profile row automatically.
-- ============================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_role public.user_role;
  v_name text;
  v_phone text;
begin
  if lower(coalesce(new.raw_user_meta_data ->> 'skip_profile', 'false')) = 'true' then
    return new;
  end if;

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
