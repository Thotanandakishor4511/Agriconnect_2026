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
function readExpo(name: 'EXPO_PUBLIC_SUPABASE_URL' | 'EXPO_PUBLIC_SUPABASE_ANON_KEY'): string {
  try {
    if (name === 'EXPO_PUBLIC_SUPABASE_URL') return process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
    return process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
  } catch {
    return '';
  }
}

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

export const hasSupabaseConfig = hasUsableCredentials();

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
