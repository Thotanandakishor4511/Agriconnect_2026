import { configureDemoPersistence, getApi, isDemoMode } from '@agriconnect/supabase';

export const DEMO_STORAGE_KEY = 'agriconnect:admin:demo:v1';

/**
 * The admin web app persists the demo data engine in localStorage so edits
 * (new users, stock adjustments, status changes, settlements…) survive reloads.
 * Server-side rendering never touches window; the store simply falls back to
 * the in-memory seed in that case.
 */
if (typeof window !== 'undefined') {
  try {
    configureDemoPersistence({
      load: () => window.localStorage.getItem(DEMO_STORAGE_KEY),
      save: (state) => window.localStorage.setItem(DEMO_STORAGE_KEY, state),
      clear: () => window.localStorage.removeItem(DEMO_STORAGE_KEY),
    });
  } catch {
    // Private-mode browsers may block localStorage — demo mode still works in memory.
  }
}

export const api = getApi();
export { isDemoMode };
