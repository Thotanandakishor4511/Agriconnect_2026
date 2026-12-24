import type { ColorTokens } from '@agriconnect/shared';
import React from 'react';
import { Text } from 'react-native';
import {
  Card,
  SectionTitle,
  SegmentedTabs,
  spacing,
  useThemeStore,
  type ThemeMode,
  useThemeStyles,
  defineStyles
} from './index';

/** Appearance preference in Profile: System (default), Light or Dark, saved on device. */
export function AppearanceSection() {
  const styles = useThemeStyles(makeStyles);
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);
  return (
    <>
      <SectionTitle title="Appearance" icon="color-palette-outline" />
      <Card style={styles.card}>
        <SegmentedTabs
          value={mode}
          fill
          onChange={(v) => setMode(v as ThemeMode)}
          tabs={[
            { value: 'system', label: 'System' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
        <Text style={styles.note}>
          {mode === 'system'
            ? 'Following your device appearance automatically.'
            : mode === 'dark'
              ? 'Dark theme is on for this app.'
              : 'Light theme is on for this app.'}
        </Text>
      </Card>
    </>
  );
}

const makeStyles = defineStyles((c) => ({
  card: { paddingVertical: spacing.md, gap: 8 },
  note: { fontSize: 11.5, color: c.muted, textAlign: 'center' },
}));
