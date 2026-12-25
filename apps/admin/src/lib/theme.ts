'use client';

import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { brand, resolveColors, type ThemeMode } from '@agriconnect/shared';
import { ADMIN_THEME_STORAGE_KEY, buildCssVars } from './theme-tokens';

export { ADMIN_THEME_STORAGE_KEY, buildCssVars };

interface AdminThemeState {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

export const useAdminThemeStore = create<AdminThemeState>()(
  persist(
    (set) => ({
      mode: 'system',
      setMode: (mode) => set({ mode }),
    }),
    { name: ADMIN_THEME_STORAGE_KEY },
  ),
);

/** Subscribes to OS prefers-color-scheme on the client. */
export function useSystemScheme(): 'light' | 'dark' {
  const [scheme, setScheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'light';
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setScheme(mq.matches ? 'dark' : 'light');
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return scheme;
}

/** Applies the resolved theme tokens and `.dark` class onto `<html>`. */
export function applyAdminThemeToDom(mode: ThemeMode, systemScheme: 'light' | 'dark'): void {
  if (typeof document === 'undefined') return;
  const dark = mode === 'dark' || (mode === 'system' && systemScheme === 'dark');
  const resolved = resolveColors(mode, systemScheme);
  const root = document.documentElement;
  root.classList.toggle('dark', dark);
  root.style.colorScheme = dark ? 'dark' : 'light';
  for (const [k, v] of Object.entries(buildCssVars(resolved))) {
    root.style.setProperty(k, v);
  }
}

/** Returns current admin theme preference, resolved palette, and setter. */
export function useAdminTheme() {
  const mode = useAdminThemeStore((s) => s.mode);
  const setMode = useAdminThemeStore((s) => s.setMode);
  const systemScheme = useSystemScheme();
  const dark = mode === 'dark' || (mode === 'system' && systemScheme === 'dark');
  const colors = resolveColors(mode, systemScheme);
  return { mode, setMode, dark, colors, systemScheme, brand };
}
