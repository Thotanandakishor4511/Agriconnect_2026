-- ============================================================================
-- Lock down direct registration RPC access
-- ----------------------------------------------------------------------------
-- Farmer self-registration and staff-assisted registration now go through the
-- `mobile-auth` Edge Function, which provisions the Supabase Auth login first
-- and then calls `register_farmer` with the service role. Anonymous/authenticated
-- clients no longer need direct execute access to the RPC.
-- ============================================================================

revoke all on function public.register_farmer(text, text, uuid, text, text, text, text, uuid) from public;
revoke all on function public.register_farmer(text, text, uuid, text, text, text, text, uuid) from anon, authenticated;
grant execute on function public.register_farmer(text, text, uuid, text, text, text, text, uuid) to service_role;
