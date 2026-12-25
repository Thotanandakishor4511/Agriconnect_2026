/**
 * SINGLE SOURCE OF TRUTH for AgriConnect colors, typography labels and spacing.
 * Change colors ONLY in ./brand.json, then run `pnpm brand:generate` so the
 * mobile app, admin app, logos, app icon and splash stay perfectly in sync.
 * Plain values only — no React Native or DOM imports.
 */
import brandJson from './brand.json' with { type: 'json' };

export const brand = brandJson;

export const colors = brandJson.colors;
export const darkColors = brandJson.dark;
export const lightColors = brandJson.colors;
export const spacing = brandJson.spacing;
export const radius = brandJson.radius;

export type ThemeMode = 'system' | 'light' | 'dark';
export type ColorTokens = typeof brandJson.colors;

/** Resolves final theme colors from the user's preference and the device appearance. */
export function resolveColors(mode: ThemeMode, system: 'light' | 'dark' | null | undefined): ColorTokens {
  const useDark = mode === 'dark' || (mode === 'system' && system === 'dark');
  return useDark ? { ...lightColors, ...darkColors } : { ...lightColors };
}
