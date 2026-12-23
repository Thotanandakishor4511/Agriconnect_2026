import type { TextStyle, ViewStyle } from 'react-native';
import { brand, type Tone } from '@agriconnect/shared';

/** Shared brand tokens live in @agriconnect/shared; RN-specific styles live here. */
export const colors = brand.colors;
export const spacing = brand.spacing;
export const radius = brand.radius;

export const toneColors: Record<Tone, { bg: string; fg: string; border: string }> = {
  neutral: { bg: colors.neutralLight, fg: colors.neutral, border: colors.borderStrong },
  info: { bg: colors.infoLight, fg: colors.info, border: colors.infoBorder },
  warning: { bg: colors.warningLight, fg: colors.warning, border: colors.warningBorder },
  success: { bg: colors.successLight, fg: colors.success, border: colors.primaryMid },
  danger: { bg: colors.dangerLight, fg: colors.danger, border: colors.dangerBorder },
  purple: { bg: colors.purpleLight, fg: colors.purple, border: colors.purpleBorder },
  green: { bg: colors.primaryLight, fg: colors.primaryDark, border: colors.primaryMid },
};

export const shadow: ViewStyle = {
  shadowColor: colors.shadow,
  shadowOpacity: 0.07,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 7 },
  elevation: 3,
};

export const shadowSoft: ViewStyle = {
  shadowColor: colors.shadow,
  shadowOpacity: 0.055,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 1,
};

export const shadowFloating: ViewStyle = {
  shadowColor: colors.shadow,
  shadowOpacity: 0.14,
  shadowRadius: 22,
  shadowOffset: { width: 0, height: 10 },
  elevation: 8,
};

export const typography = {
  h1: { fontSize: 27, fontWeight: '800', color: colors.deepGreen, letterSpacing: -0.6 } as TextStyle,
  h2: { fontSize: 21, fontWeight: '800', color: colors.text, letterSpacing: -0.35 } as TextStyle,
  h3: { fontSize: 16.5, fontWeight: '800', color: colors.text, letterSpacing: -0.15 } as TextStyle,
  body: { fontSize: 14, color: colors.text, lineHeight: 21 } as TextStyle,
  small: { fontSize: 12.5, color: colors.muted, lineHeight: 18 } as TextStyle,
  label: { fontSize: 11.5, fontWeight: '800', color: colors.muted, letterSpacing: 0.7, textTransform: 'uppercase' } as TextStyle,
  button: { fontSize: 15, fontWeight: '800', letterSpacing: 0.1 } as TextStyle,
} as const;
