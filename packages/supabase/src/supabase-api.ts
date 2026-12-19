import type { AgriApi } from './api-contract';
import { createDemoApi } from './demo-api';
import { isDemoMode } from './supabase-client';
import { getSupabase } from './supabase-client';
import { createAdminApi } from './supabase-api-admin';
import { createCoreApi } from './supabase-api-core';
import { createOpsApi } from './supabase-api-ops';
import { createReportsApi } from './supabase-api-reports';

/** Builds the Supabase-backed API implementation (RLS + RPCs). */
export function createSupabaseApi(): AgriApi {
  const sb = getSupabase();
  return {
    mode: 'supabase',
    ...createCoreApi(sb),
    ...createOpsApi(sb),
    ...createAdminApi(sb),
    ...createReportsApi(sb),
  };
}

let cached: AgriApi | null = null;

/**
 * Returns the singleton API for the current environment:
 *   - `demoApi`   when Supabase env vars are absent (default)
 *   - `supabaseApi` when Supabase URL + anon key are configured (and demo mode is not forced)
 */
export function getApi(): AgriApi {
  if (cached) return cached;
  cached = isDemoMode ? createDemoApi() : createSupabaseApi();
  return cached;
}
