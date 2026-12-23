import type { Metadata, Viewport } from 'next';
import type { CSSProperties } from 'react';
import { brand } from '@agriconnect/shared';
import './globals.css';
import { Providers } from '@/components/providers';

export const metadata: Metadata = {
  title: `${brand.name} Admin Console`,
  description: `${brand.tagline} — admin console for orders, inventory, commissions, field teams and reports.`,
  icons: {
    icon: [{ url: '/icon.svg', type: 'image/svg+xml' }],
    shortcut: '/icon.svg',
  },
};

export const viewport: Viewport = {
  themeColor: brand.colors.cream,
};

// Single source of truth: all CSS/Tailwind color variables come from brand.json.
const brandVars = {
  '--brand-cream': brand.colors.cream,
  '--brand-mint': brand.colors.mintTile,
  '--brand-olive': brand.colors.olive,
  '--brand-deep': brand.colors.deepGreen,
  '--brand-muted': brand.colors.muted,
  '--color-cream': brand.colors.cream,
  '--color-cream-dark': brand.colors.canvas,
  '--color-ink': brand.colors.text,
  '--color-ink-soft': brand.colors.textSoft,
  '--color-ink-muted': brand.colors.muted,
  '--color-line': brand.colors.border,
  '--color-agri-50': brand.colors.primaryLight,
  '--color-agri-100': brand.colors.mintTile,
  '--color-agri-200': brand.colors.primaryMid,
  '--color-agri-500': brand.colors.tree,
  '--color-agri-600': brand.colors.primary,
  '--color-agri-700': brand.colors.primaryDark,
  '--color-agri-900': brand.colors.primaryDeep,
} as CSSProperties;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" style={brandVars}>
      <body className="min-h-screen antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
