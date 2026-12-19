import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

export type AgriSupabaseClient = SupabaseClient<Database>;

/**
 * Environment access that works in both Next.js (NEXT_PUBLIC_*) and Expo
 * (EXPO_PUBLIC_*). Each variable is read through a literal
 * `process.env.NAME` member expression so Next.js/Turbopack and Expo Metro
 * can statically inline the values at build time. The try/catch guards the
 * platform that does not define that prefix (or `process` at runtime).
 */
function readExpo(name: 'EXPO_PUBLIC_SUPABASE_URL' | 'EXPO_PUBLIC_SUPABASE_ANON_KEY' | 'EXPO_PUBLIC_DEMO_MODE'): string {
  try {
    if (name === 'EXPO_PUBLIC_SUPABASE_URL') return process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
    if (name === 'EXPO_PUBLIC_SUPABASE_ANON_KEY') return process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
    return process.env.EXPO_PUBLIC_DEMO_MODE ?? '';
  } catch {
    return '';
  }
}

function readNext(name: 'NEXT_PUBLIC_SUPABASE_URL' | 'NEXT_PUBLIC_SUPABASE_ANON_KEY' | 'NEXT_PUBLIC_DEMO_MODE'): string {
  try {
    if (name === 'NEXT_PUBLIC_SUPABASE_URL') return process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
    if (name === 'NEXT_PUBLIC_SUPABASE_ANON_KEY') return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
    return process.env.NEXT_PUBLIC_DEMO_MODE ?? '';
  } catch {
    return '';
  }
}

const SUPABASE_URL = (readExpo('EXPO_PUBLIC_SUPABASE_URL') || readNext('NEXT_PUBLIC_SUPABASE_URL')).trim();
const SUPABASE_ANON_KEY = (readExpo('EXPO_PUBLIC_SUPABASE_ANON_KEY') || readNext('NEXT_PUBLIC_SUPABASE_ANON_KEY')).trim();
const EXPLICIT_DEMO = (readExpo('EXPO_PUBLIC_DEMO_MODE') || readNext('NEXT_PUBLIC_DEMO_MODE')).trim().toLowerCase();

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
