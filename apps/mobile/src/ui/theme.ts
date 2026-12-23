import type { TextStyle, ViewStyle } from 'react-native';
import { brand, type Tone } from '@agriconnect/shared';

/** Shared brand tokens live in @agriconnect/shared; RN-specific styles live here. */
export const colors = brand.colors;
export const spacing = brand.spacing;
export const radius = brand.radius;

export const toneColors: Record<Tone, { bg: string; fg: string; border: string }> = {
  neutral: { bg: colors.neutralLight, fg: colors.neutral, border: '#DDE1DE' },
  info: { bg: colors.infoLight, fg: colors.info, border: '#C9DDF2' },
  warning: { bg: colors.warningLight, fg: colors.warning, border: '#F6DDB0' },
  success: { bg: colors.successLight, fg: colors.success, border: '#BFE0CC' },
  danger: { bg: colors.dangerLight, fg: colors.danger, border: '#F3C4BE' },
  purple: { bg: colors.purpleLight, fg: colors.purple, border: '#D5C8F2' },
  green: { bg: colors.primaryLight, fg: colors.primaryDark, border: colors.primaryMid },
};

export const shadow: ViewStyle = {
  shadowColor: '#0E261A',
  shadowOpacity: 0.07,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 7 },
  elevation: 3,
};

export const shadowSoft: ViewStyle = {
  shadowColor: '#0E261A',
  shadowOpacity: 0.055,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 1,
};

export const shadowFloating: ViewStyle = {
  shadowColor: '#0E261A',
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
