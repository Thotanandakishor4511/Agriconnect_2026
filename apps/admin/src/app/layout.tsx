import type { Metadata, Viewport } from 'next';
import type { CSSProperties } from 'react';
import { brand, lightColors, darkColors } from '@agriconnect/shared';
import { ADMIN_THEME_STORAGE_KEY, buildCssVars } from '@/lib/theme-tokens';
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
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: lightColors.cream },
    { media: '(prefers-color-scheme: dark)', color: darkColors.cream },
  ],
};

// Single source of truth: all CSS/Tailwind color variables come from brand.json.
const brandVars = buildCssVars(lightColors) as CSSProperties;
const lightVarsJson = JSON.stringify(buildCssVars(lightColors));
const darkVarsJson = JSON.stringify(buildCssVars(darkColors));

const themeBootstrapScript = `(function(){try{var raw=localStorage.getItem(${JSON.stringify(ADMIN_THEME_STORAGE_KEY)});var parsed=raw?JSON.parse(raw):null;var mode=(parsed&&parsed.state&&parsed.state.mode)||'system';var sys=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';var isDark=mode==='dark'||(mode==='system'&&sys==='dark');var vars=isDark?${darkVarsJson}:${lightVarsJson};var r=document.documentElement;r.classList.toggle('dark',isDark);r.style.colorScheme=isDark?'dark':'light';for(var k in vars){r.style.setProperty(k,vars[k]);}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" style={brandVars} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrapScript }} />
      </head>
      <body className="min-h-screen antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
