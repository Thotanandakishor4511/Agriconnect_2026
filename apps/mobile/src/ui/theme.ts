import { useMemo } from 'react';
import { Appearance, StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  brand,
  resolveColors,
  spacing,
  radius,
  type ColorTokens,
  type ThemeMode,
  type Tone,
} from '@agriconnect/shared';

/* ─────────────────────────── Theme preference ─────────────────────────── */

export interface ThemeState {
  mode: ThemeMode;
  /** Live device appearance from Appearance.addChangeListener (not persisted). */
  systemScheme: 'light' | 'dark' | null;
  setMode: (mode: ThemeMode) => void;
  setSystemScheme: (scheme: 'light' | 'dark' | null) => void;
}

/** 'system' (default) follows the device; 'light' / 'dark' override it. Only `mode` is persisted. */
export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      mode: 'system',
      systemScheme: Appearance.getColorScheme(),
      setMode: (mode) => set({ mode }),
      setSystemScheme: (systemScheme) => set({ systemScheme }),
    }),
    {
      name: 'agriconnect.theme.v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ mode: state.mode }),
    },
  ),
);

/** Combines useColorScheme() with the live Appearance listener for MIUI/Android reliability. */
export function useSystemScheme(): 'light' | 'dark' | null {
  const hookScheme = useColorScheme();
  const listened = useThemeStore((s) => s.systemScheme);
  return listened ?? hookScheme;
}

export { spacing, radius, brand };
export type { ColorTokens, ThemeMode };

let activeColors: ColorTokens = resolveColors(useThemeStore.getState().mode, Appearance.getColorScheme());

/** Sets the resolved palette for this render pass (called by useAppTheme). */
export function setActiveThemeColors(next: ColorTokens): void {
  activeColors = next;
}

/** Reactive palette: reading `colors.card` always returns the active theme's value. */
export const colors: ColorTokens = new Proxy({} as ColorTokens, {
  get: (_, key) => (activeColors as unknown as Record<string, string>)[String(key)],
  ownKeys: () => Reflect.ownKeys(activeColors),
  getOwnPropertyDescriptor: (_, key) => ({
    enumerable: true,
    configurable: true,
    value: (activeColors as unknown as Record<string, string>)[String(key)],
  }),
});

type RNStyle = ViewStyle | TextStyle | ImageStyle;
type AnyStyles = { [key: string]: RNStyle | false | null | undefined };

/**
 * Style builders must produce PLAIN style objects inside components — Hermes JSI
 * cannot bridge Proxy or getter-based style objects (that rendered a blank screen).
 * Use: `const makeStyles = (c: ColorTokens) => ({...});` at module level and
 * `const styles = useThemeStyles(makeStyles);` inside each component.
 */
/** Contextual-typing helper so style literals stay narrow (like StyleSheet.create). */
export function defineStyles<T extends AnyStyles>(build: (c: ColorTokens) => T & AnyStyles): (c: ColorTokens) => T {
  return build;
}

/** Returns plain, RN-registered styles for the active light/dark palette. */
export function useThemeStyles<T extends AnyStyles>(build: (c: ColorTokens) => T & AnyStyles): T {
  const mode = useThemeStore((s) => s.mode);
  const system = useSystemScheme();
  const active = useMemo(() => resolveColors(mode, system), [mode, system]);
  setActiveThemeColors(active);
  return useMemo(
    () => StyleSheet.create(build(active) as Parameters<typeof StyleSheet.create>[0]) as unknown as T,
    [active, build],
  );
}

/** Call once at the root to resolve theme and get the toggle helpers. */
export function useAppTheme() {
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);
  const system = useSystemScheme();
  const resolved = useMemo(() => resolveColors(mode, system), [mode, system]);
  setActiveThemeColors(resolved);
  const dark = mode === 'dark' || (mode === 'system' && system === 'dark');
  return { colors: resolved, dark, mode, setMode, system };
}

/* ─────────────────────────── Derived RN styles ─────────────────────────── */

export const toneColors: Record<Tone, { bg: string; fg: string; border: string }> = new Proxy(
  {} as Record<Tone, { bg: string; fg: string; border: string }>,
  {
    get: (_, key) => {
      switch (key) {
        case 'neutral': return { bg: colors.neutralLight, fg: colors.neutral, border: colors.borderStrong };
        case 'info': return { bg: colors.infoLight, fg: colors.info, border: colors.infoBorder };
        case 'warning': return { bg: colors.warningLight, fg: colors.warning, border: colors.warningBorder };
        case 'success': return { bg: colors.successLight, fg: colors.success, border: colors.successBorder };
        case 'danger': return { bg: colors.dangerLight, fg: colors.danger, border: colors.dangerBorder };
        case 'purple': return { bg: colors.purpleLight, fg: colors.purple, border: colors.purpleBorder };
        default: return { bg: colors.primaryLight, fg: colors.primaryDark, border: colors.primaryMid };
      }
    },
    ownKeys: () => ['neutral', 'info', 'warning', 'success', 'danger', 'purple', 'green'],
    getOwnPropertyDescriptor: (_, key) => ({ enumerable: true, configurable: true, value: toneColors[key as Tone] }),
  },
);

function proxyStyle(build: () => ViewStyle): ViewStyle {
  return new Proxy({} as ViewStyle, {
    get: (_, key) => build()[String(key) as keyof ViewStyle],
    ownKeys: () => Reflect.ownKeys(build()),
    getOwnPropertyDescriptor: (_, key) => ({ enumerable: true, configurable: true, value: build()[String(key) as keyof ViewStyle] }),
  });
}

export const shadow: ViewStyle = proxyStyle(() => ({ shadowColor: colors.shadow, shadowOpacity: 0.07, shadowRadius: 16, shadowOffset: { width: 0, height: 7 }, elevation: 3 }));
export const shadowSoft: ViewStyle = proxyStyle(() => ({ shadowColor: colors.shadow, shadowOpacity: 0.055, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 }));
export const shadowFloating: ViewStyle = proxyStyle(() => ({ shadowColor: colors.shadow, shadowOpacity: 0.14, shadowRadius: 22, shadowOffset: { width: 0, height: 10 }, elevation: 8 }));

/** Consistent type scale shared by every screen and shared component. */
export const typography = {
  get display(): TextStyle { return { fontSize: 30, fontWeight: '800', color: colors.deepGreen, letterSpacing: -0.7 }; },
  get h1(): TextStyle { return { fontSize: 27, fontWeight: '800', color: colors.deepGreen, letterSpacing: -0.6 }; },
  get h2(): TextStyle { return { fontSize: 21, fontWeight: '800', color: colors.text, letterSpacing: -0.35 }; },
  get h3(): TextStyle { return { fontSize: 16.5, fontWeight: '800', color: colors.text, letterSpacing: -0.15 }; },
  get cardTitle(): TextStyle { return { fontSize: 15, fontWeight: '700', color: colors.text, letterSpacing: -0.1 }; },
  get body(): TextStyle { return { fontSize: 14, color: colors.text, lineHeight: 21 }; },
  get bodyStrong(): TextStyle { return { fontSize: 14.5, fontWeight: '700', color: colors.text, lineHeight: 21 }; },
  get small(): TextStyle { return { fontSize: 12.5, color: colors.muted, lineHeight: 18 }; },
  get caption(): TextStyle { return { fontSize: 11.5, color: colors.muted, lineHeight: 16 }; },
  get label(): TextStyle { return { fontSize: 11.5, fontWeight: '800', color: colors.muted, letterSpacing: 0.7, textTransform: 'uppercase' }; },
  get button(): TextStyle { return { fontSize: 15, fontWeight: '800', letterSpacing: 0.1 }; },
};

/** Shared icon & control geometry tokens (dp). */
export const iconSize = { xs: 10, sm: 12, md: 16, lg: 20, xl: 24, hero: 28 } as const;
export const controlHeight = { sm: 40, md: 50, lg: 54, input: 50, touch: 44 } as const;
/** Maximum centered content width on tablets / landscape. */
export const contentMaxWidth = 760;
