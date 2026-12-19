-- ============================================================================
-- AgriConnect · 0005 Storage buckets & policies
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
