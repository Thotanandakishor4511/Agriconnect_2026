import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

export type AgriSupabaseClient = SupabaseClient<Database>;

/**
 * Environment access that works in both Next.js (NEXT_PUBLIC_*) and Expo
 * (EXPO_PUBLIC_*). Each variable is referenced statically so bundlers inline it.
 */
const env = typeof process !== 'undefined' ? process.env : ({} as Record<string, string | undefined>);

const SUPABASE_URL = (env.EXPO_PUBLIC_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
const SUPABASE_ANON_KEY = (env.EXPO_PUBLIC_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
const EXPLICIT_DEMO = (env.EXPO_PUBLIC_DEMO_MODE || env.NEXT_PUBLIC_DEMO_MODE || '').trim().toLowerCase();

/** Keys copied straight from `.env.example` should not count as real configuration. */
function hasUsableCredentials(): boolean {
  if (!/^https?:\/\//.test(SUPABASE_URL)) return false;
  if (SUPABASE_ANON_KEY.length < 20) return false;
  if (SUPABASE_URL.includes('YOUR-PROJECT-REF') || SUPABASE_ANON_KEY.startsWith('YOUR-')) return false;
  return true;
}

/**
 * Demo mode is the default whenever Supabase credentials are missing/placeholder.
 * Explicitly set *_DEMO_MODE=true to force demo mode, or "false" to insist on Supabase.
 */
export const isDemoMode: boolean = EXPLICIT_DEMO === 'true' || !hasUsableCredentials();
export const apiMode: 'demo' | 'supabase' = isDemoMode ? 'demo' : 'supabase';
export const hasSupabaseConfig = hasUsableCredentials();

let client: AgriSupabaseClient | null = null;

/** Lazily creates the singleton Supabase client. Throws if called without credentials. */
export function getSupabase(): AgriSupabaseClient {
  if (!hasUsableCredentials()) {
    throw new Error(
      'Supabase is not configured. Add SUPABASE_URL and SUPABASE_ANON_KEY to your environment, or leave them empty to use demo mode.',
    );
  }
  if (!client) {
    client = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }
  return client;
}
