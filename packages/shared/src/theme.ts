/**
 * SINGLE SOURCE OF TRUTH for Agri Connect colors, typography labels and spacing.
 * Change colors ONLY in ./brand.json, then run `pnpm brand:generate` so the
 * mobile app, admin app, logos, app icon and splash stay perfectly in sync.
 * Plain values only — no React Native or DOM imports.
 */
import brandJson from './brand.json' with { type: 'json' };

export const brand = brandJson;

export const colors = brandJson.colors;
export const spacing = brandJson.spacing;
export const radius = brandJson.radius;
