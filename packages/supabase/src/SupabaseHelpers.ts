import type { Profile, Village } from '@agriconnect/shared';
import type { AgriSupabaseClient } from './SupabaseClient';

type Result<T> = { data: T | null; error: { message: string } | null };

/** Unwraps a Supabase `{ data, error }` response, throwing on error. */
export async function unwrap<T>(p: PromiseLike<Result<T>>, fallback = 'Request failed'): Promise<T> {
  const res = await p;
  if (res.error) throw new Error(res.error.message || fallback);
  return res.data as T;
}

/** Unwraps a Supabase response for a maybe-single row, returning null when absent. */
export async function maybe<T>(p: PromiseLike<Result<T>>): Promise<T | null> {
  const res = await p;
  if (res.error) {
    // PGRST116 = no rows returned by .single()
    if (res.error.message?.toLowerCase().includes('0 rows') || res.error.message?.includes('PGRST116')) return null;
    throw new Error(res.error.message);
  }
  return res.data ?? null;
}

/** Indexes rows by their `id` field for quick lookups. */
export function indexById<T extends { id: string }>(rows: T[]): Map<string, T> {
  return new Map(rows.map((r) => [r.id, r]));
}

/** Normalises an optional string for case-insensitive search comparisons. */
export const lower = (v: string | null | undefined) => (v ?? '').toLowerCase();

/** Minimal shape of a Supabase filter builder that supports `.range()`. */
type Rangeable<T> = { range(from: number, to: number): T };

/** True when a pagination limit is a positive finite number. */
export function hasValidLimit(limit: number | undefined): limit is number {
  return limit != null && Number.isFinite(limit) && limit > 0;
}

/**
 * Applies optional 0-based `offset` / `limit` pagination to a Supabase query.
 * Returns the query untouched when no valid positive limit is provided so
 * existing callers keep their unpaginated behaviour.
 */
export function applyRange<T extends Rangeable<T>>(
  q: T,
  params: { limit?: number; offset?: number },
): T {
  const limit = params.limit;
  if (!hasValidLimit(limit)) return q;
  const from = Math.max(0, Math.floor(params.offset ?? 0));
  return q.range(from, from + Math.floor(limit) - 1);
}

/**
 * Applies the same offset/limit rules to an in-memory list. Used when a
 * joined-field search or role filter has to run in the service before slicing.
 */
export function paginateRows<T>(rows: T[], params: { limit?: number; offset?: number }): T[] {
  const start = Math.max(0, Math.floor(params.offset ?? 0));
  const limit = params.limit;
  if (hasValidLimit(limit)) {
    return rows.slice(start, start + Math.floor(limit));
  }
  return start > 0 ? rows.slice(start) : rows;
}

/* ─────────────────────────── edge functions ─────────────────────────── */

type EdgeErrorWithContext = {
  message?: string;
  context?: {
    clone?: () => { json?: () => Promise<unknown>; text?: () => Promise<string> };
  };
};

/** Reads the JSON `{ error }` (or plain text) body of a failed Edge Function response. */
async function edgeErrorMessage(error: unknown): Promise<string> {
  const err = error as EdgeErrorWithContext | null;
  const response = err?.context?.clone?.();
  if (response) {
    try {
      const body = await response.json?.();
      if (body && typeof body === 'object') {
        const record = body as Record<string, unknown>;
        if (typeof record.error === 'string' && record.error.trim()) return record.error;
        if (typeof record.message === 'string' && record.message.trim()) return record.message;
      }
    } catch {
      // fall through to text body
    }
    try {
      const text = await response.text?.();
      if (text && text.trim()) return text.trim().slice(0, 240);
    } catch {
      // fall through to generic message
    }
  }
  if (err?.message && /failed to send|relay error|failed to fetch|network/i.test(err.message)) {
    return 'Could not reach the server. Check your connection and try again.';
  }
  return err?.message || 'Request failed';
}

/**
 * Invokes a Supabase Edge Function. Session JWT forwarding is handled by
 * supabase-js automatically; thrown errors carry the function's JSON message.
 */
export async function invokeEdge<T>(sb: AgriSupabaseClient, name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb.functions.invoke(name, { body });
  if (error) throw new Error(await edgeErrorMessage(error));
  if (data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string') {
    throw new Error((data as { error: string }).error);
  }
  return data as T;
}

/* ─────────────────────────── status helpers ─────────────────────────── */

/** Order statuses counted as sales in dashboards and reports. */
export const SALE_STATUSES = ['delivered', 'payment_confirmed', 'payment_pending'];

/** True when an order status counts as a sale in dashboards and reports. */
export const isSaleStatus = (status: string) => SALE_STATUSES.includes(status);

/* ─────────────────────────── shared reference reads ─────────────────────────── */

type ReferenceCacheEntry<T> = { promise: Promise<T>; expiresAt: number };
type ReferenceCache = {
  profiles?: ReferenceCacheEntry<unknown>;
  villages?: ReferenceCacheEntry<unknown>;
};

/**
 * Short-lived cache for the two small shared reference tables (profiles and
 * villages). Several enrichment methods run in parallel for one screen; this
 * collapses their repeated reads into a single request per client. Mutations
 * call `invalidateReferenceCache` so the next read is always fresh.
 */
const REFERENCE_TTL_MS = 5_000;
const referenceCache = new WeakMap<AgriSupabaseClient, ReferenceCache>();

/** Returns (or creates) the per-client reference-data cache bag. */
function cacheFor(sb: AgriSupabaseClient): ReferenceCache {
  let entry = referenceCache.get(sb);
  if (!entry) {
    entry = {};
    referenceCache.set(sb, entry);
  }
  return entry;
}

/** Reads a cached reference list or loads it once and stores the promise. */
function cachedReference<T>(
  sb: AgriSupabaseClient,
  key: keyof ReferenceCache,
  loader: () => Promise<T>,
): Promise<T> {
  const bag = cacheFor(sb);
  const now = Date.now();
  const existing = bag[key] as ReferenceCacheEntry<T> | undefined;
  if (existing && existing.expiresAt > now) return existing.promise;
  const promise = loader().catch((err) => {
    // Never keep a rejected promise cached.
    const current = cacheFor(sb)[key];
    if (current && current.promise === promise) delete cacheFor(sb)[key];
    throw err;
  });
  bag[key] = { promise, expiresAt: now + REFERENCE_TTL_MS };
  return promise;
}

/**
 * Drops cached profiles and/or villages for one Supabase client. Call after
 * any mutation that changes profile or village rows.
 */
export function invalidateReferenceCache(
  sb: AgriSupabaseClient,
  key?: keyof ReferenceCache,
): void {
  const bag = referenceCache.get(sb);
  if (!bag) return;
  if (key) delete bag[key];
  else {
    delete bag.profiles;
    delete bag.villages;
  }
}

/**
 * Runs an `.in(...)` query in bounded ID chunks so PostgREST URL query strings
 * never exceed proxy/HTTP length limits at 100k+ scale.
 */
export async function fetchInChunks<T>(
  ids: (string | null | undefined)[],
  loader: (chunk: string[]) => Promise<T[]>,
  chunkSize = 100,
): Promise<T[]> {
  const unique = Array.from(new Set(ids.filter((id): id is string => typeof id === 'string' && id.length > 0)));
  if (!unique.length) return [];
  if (unique.length <= chunkSize) return loader(unique);
  const batches: string[][] = [];
  for (let i = 0; i < unique.length; i += chunkSize) {
    batches.push(unique.slice(i, i + chunkSize));
  }
  const results = await Promise.all(batches.map(loader));
  return results.flat();
}

/**
 * Fetches every page of a deterministic query using `.range()`, avoiding
 * PostgREST's default 1,000-row cap on unpaginated reads.
 */
export async function fetchAllRows<T>(
  buildPage: (from: number, to: number) => PromiseLike<Result<T[]>>,
  pageSize = 1000,
): Promise<T[]> {
  const out: T[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const batch = await unwrap<T[]>(buildPage(offset, offset + pageSize - 1));
    out.push(...batch);
    if (batch.length < pageSize) break;
  }
  return out;
}

/**
 * Fetches only the requested profiles by id (chunked `.in('id', ...)`),
 * avoiding full-table `profiles` scans during enrichment at 100k+ scale.
 * Checks the short-lived full-profiles cache first if already populated.
 */
export async function fetchProfilesByIds(
  sb: AgriSupabaseClient,
  ids: (string | null | undefined)[],
): Promise<Profile[]> {
  const unique = Array.from(new Set(ids.filter((id): id is string => typeof id === 'string' && id.length > 0)));
  if (!unique.length) return [];
  const bag = cacheFor(sb);
  const cached = bag.profiles as ReferenceCacheEntry<Profile[]> | undefined;
  if (cached && cached.expiresAt > Date.now()) {
    const all = await cached.promise;
    const needed = new Set(unique);
    return all.filter((p) => needed.has(p.id));
  }
  return fetchInChunks(unique, (chunk) =>
    unwrap<Profile[]>(sb.from('profiles').select('*').in('id', chunk)),
  );
}

/** Reads all profiles (short-lived cached shared reference data, auto-paged past 1,000 rows). */
export async function fetchProfiles(sb: AgriSupabaseClient): Promise<Profile[]> {
  return cachedReference(sb, 'profiles', () =>
    fetchAllRows<Profile>((from, to) => sb.from('profiles').select('*').order('id').range(from, to)),
  );
}

/** Reads all villages ordered by name (short-lived cached shared reference data). */
export async function fetchVillages(sb: AgriSupabaseClient): Promise<Village[]> {
  return cachedReference(sb, 'villages', () =>
    fetchAllRows<Village>((from, to) => sb.from('villages').select('*').order('name').range(from, to)),
  );
}
