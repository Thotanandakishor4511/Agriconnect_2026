import type { TextStyle, ViewStyle } from 'react-native';
import type { Tone } from '@agriconnect/shared';

export const colors = {
  primary: '#1B7F4B',
  primaryDark: '#14603A',
  primaryDeep: '#0E4429',
  primaryLight: '#E7F4EC',
  primaryMid: '#CDE7D6',
  accent: '#E9A23B',
  accentLight: '#FDF3E1',
  bg: '#FAF7F0',
  bgAlt: '#F3EFE5',
  card: '#FFFFFF',
  text: '#15271D',
  textSoft: '#3E5147',
  muted: '#73827A',
  border: '#E5E8E2',
  borderStrong: '#CFD6CE',
  danger: '#C0392B',
  dangerLight: '#FDECEA',
  success: '#1B7F4B',
  successLight: '#E7F4EC',
  warning: '#B7791F',
  warningLight: '#FEF3DF',
  info: '#2B6CB0',
  infoLight: '#E6F0FA',
  purple: '#6B46C1',
  purpleLight: '#EFE9FB',
  neutral: '#5F6B64',
  neutralLight: '#EEF0EE',
  white: '#FFFFFF',
  overlay: 'rgba(14, 38, 26, 0.45)',
} as const;

export const toneColors: Record<Tone, { bg: string; fg: string; border: string }> = {
  neutral: { bg: colors.neutralLight, fg: colors.neutral, border: '#DDE1DE' },
  info: { bg: colors.infoLight, fg: colors.info, border: '#C9DDF2' },
  warning: { bg: colors.warningLight, fg: colors.warning, border: '#F6DDB0' },
  success: { bg: colors.successLight, fg: colors.success, border: '#BFE0CC' },
  danger: { bg: colors.dangerLight, fg: colors.danger, border: '#F3C4BE' },
  purple: { bg: colors.purpleLight, fg: colors.purple, border: '#D5C8F2' },
  green: { bg: colors.primaryLight, fg: colors.primaryDark, border: colors.primaryMid },
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 22, full: 999 } as const;

export const shadow: ViewStyle = {
  shadowColor: '#0E261A',
  shadowOpacity: 0.07,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 2,
};

export const typography = {
  h1: { fontSize: 26, fontWeight: '800', color: colors.text, letterSpacing: -0.4 } as TextStyle,
  h2: { fontSize: 20, fontWeight: '700', color: colors.text, letterSpacing: -0.2 } as TextStyle,
  h3: { fontSize: 16, fontWeight: '700', color: colors.text } as TextStyle,
  body: { fontSize: 14, color: colors.text, lineHeight: 20 } as TextStyle,
  small: { fontSize: 12.5, color: colors.muted, lineHeight: 17 } as TextStyle,
  label: { fontSize: 12, fontWeight: '700', color: colors.textSoft, letterSpacing: 0.3, textTransform: 'uppercase' } as TextStyle,
  button: { fontSize: 15, fontWeight: '700', letterSpacing: 0.1 } as TextStyle,
} as const;
