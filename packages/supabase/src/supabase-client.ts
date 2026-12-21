import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

/** Typed Supabase client shared by every feature repository. */
export type AgriSupabaseClient = SupabaseClient<Database>;

/* ─────────────────────────── configuration ─────────────────────────── */

/**
 * Reads an Expo public env var. Uses literal `process.env.NAME` member
 * expressions so Metro can statically inline the values at build time.
 */
function readExpo(name: 'EXPO_PUBLIC_SUPABASE_URL' | 'EXPO_PUBLIC_SUPABASE_ANON_KEY'): string {
  try {
    if (name === 'EXPO_PUBLIC_SUPABASE_URL') return process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
    return process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
  } catch {
    return '';
  }
}

/**
 * Reads a Next.js public env var. Uses literal `process.env.NAME` member
 * expressions so Turbopack can statically inline the values at build time.
 */
function readNext(name: 'NEXT_PUBLIC_SUPABASE_URL' | 'NEXT_PUBLIC_SUPABASE_ANON_KEY'): string {
  try {
    if (name === 'NEXT_PUBLIC_SUPABASE_URL') return process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
    return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
  } catch {
    return '';
  }
}

const SUPABASE_URL = (readExpo('EXPO_PUBLIC_SUPABASE_URL') || readNext('NEXT_PUBLIC_SUPABASE_URL')).trim();
const SUPABASE_ANON_KEY = (readExpo('EXPO_PUBLIC_SUPABASE_ANON_KEY') || readNext('NEXT_PUBLIC_SUPABASE_ANON_KEY')).trim();

/** Keys copied straight from `.env.example` should not count as real configuration. */
function hasUsableCredentials(): boolean {
  if (!/^https?:\/\//.test(SUPABASE_URL)) return false;
  if (SUPABASE_ANON_KEY.length < 20) return false;
  if (SUPABASE_URL.includes('YOUR-PROJECT-REF') || SUPABASE_ANON_KEY.startsWith('YOUR-')) return false;
  return true;
}

/** Whether the current app has usable Supabase URL + anon key configured. */
export const hasSupabaseConfig = hasUsableCredentials();

/* ─────────────────────────── client singleton ─────────────────────────── */

let client: AgriSupabaseClient | null = null;

/** Lazily creates the singleton Supabase client. Throws if credentials are missing. */
export function getSupabase(): AgriSupabaseClient {
  if (!hasUsableCredentials()) {
    throw new Error(
      'Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (admin) or EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY (mobile apps).',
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
