// Shared helpers for Agri Connect Edge Functions (Deno runtime).
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const MOCK_OTP = '123456';
export const MAX_VILLAGES_PER_AGRONOMIST = 6;

export const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export function preflight(): Response {
  return new Response('ok', { headers: corsHeaders });
}

export function env(name: string): string {
  return Deno.env.get(name) ?? '';
}

export function serviceClient(): SupabaseClient {
  return createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export function anonClient(): SupabaseClient {
  const key = env('SUPABASE_ANON_KEY') || env('SUPABASE_PUBLISHABLE_KEY') || '';
  return createClient(env('SUPABASE_URL'), key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/** User-scoped client: forwards the caller's JWT so RLS / auth.uid() apply. */
export function userClient(token: string): SupabaseClient {
  const key = env('SUPABASE_ANON_KEY') || env('SUPABASE_PUBLISHABLE_KEY') || '';
  return createClient(env('SUPABASE_URL'), key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

export function bearerToken(req: Request): string {
  const header = req.headers.get('Authorization') ?? req.headers.get('authorization') ?? '';
  return header.replace(/^Bearer\s+/i, '').trim();
}

/** Normalises Indian mobile input: strips +91 / 0 prefixes and non-digits. */
export function normalizePhone(value: unknown): string {
  let digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits;
}

export function isPhone(value: string): boolean {
  return /^[6-9]\d{9}$/.test(value);
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function currentSeason(now: Date = new Date()): { season: 'Kharif' | 'Rabi' | 'Summer'; year: number } {
  const m = now.getMonth() + 1;
  const y = now.getFullYear();
  if (m >= 6 && m <= 10) return { season: 'Kharif', year: y };
  if (m >= 11) return { season: 'Rabi', year: y };
  if (m <= 3) return { season: 'Rabi', year: y - 1 };
  return { season: 'Summer', year: y };
}

export function todayISO(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === 'string') return e;
  return 'Request failed';
}

/** Turns a Postgres / GoTrue error into a friendlier message. */
export function friendlyDbError(message: string, fallback: string): string {
  if (/profiles_email_key|profiles_phone_key|already registered|already been registered|email_exists/i.test(message)) {
    return 'An account with this email or mobile number already exists.';
  }
  if (/duplicate key/i.test(message)) return 'A matching record already exists.';
  return message || fallback;
}
