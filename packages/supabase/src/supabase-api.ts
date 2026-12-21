import type { AgriApi } from './api-contract';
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

/** Returns the singleton Supabase API for the current environment. */
export function getApi(): AgriApi {
  if (cached) return cached;
  cached = createSupabaseApi();
  return cached;
}
