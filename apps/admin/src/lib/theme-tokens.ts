import type { ColorTokens } from '@agriconnect/shared';

export const ADMIN_THEME_STORAGE_KEY = 'agriconnect.admin.theme.v1';

/** Builds the CSS custom-property map for a resolved brand palette. */
export function buildCssVars(c: ColorTokens): Record<string, string> {
  return {
    '--brand-cream': c.cream,
    '--brand-mint': c.mintTile,
    '--brand-olive': c.olive,
    '--brand-deep': c.deepGreen,
    '--brand-muted': c.muted,
    '--color-cream': c.cream,
    '--color-cream-dark': c.canvas,
    '--color-surface': c.card,
    '--color-surface-tint': c.cardTint,
    '--color-ink': c.text,
    '--color-ink-soft': c.textSoft,
    '--color-ink-muted': c.muted,
    '--color-line': c.border,
    '--color-line-strong': c.borderStrong,
    '--color-agri-50': c.primaryLight,
    '--color-agri-100': c.mintTile,
    '--color-agri-200': c.primaryMid,
    '--color-agri-500': c.tree,
    '--color-agri-600': c.primary,
    '--color-agri-700': c.primaryDark,
    '--color-agri-900': c.primaryDeep,
    '--color-primary-button': c.primaryButton,
    '--color-on-primary': c.onPrimary,
    '--color-skeleton': c.skeleton,
    '--color-overlay': c.overlay,
  };
}
