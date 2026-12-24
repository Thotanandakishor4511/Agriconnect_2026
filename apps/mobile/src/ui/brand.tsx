import {
  useThemeStyles,
  defineStyles
} from '@/ui';
import React from 'react';
import {Text, View} from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import {
  brand,
  type ColorTokens
} from '@agriconnect/shared';

/**
 * Canonical botanical tree + sun mark.
 * Geometry matches assets/brand/tree-sun-mark.template.svg; colors come from
 * packages/shared/src/brand.json so app UI and every logo asset stay in sync.
 */
export function BrandMark({ size = 40 }: { size?: number }) {
  const c = brand.colors;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel={`${brand.name} logo`}>
      <Rect width="100" height="100" rx="22" fill={c.mintTile} />
      <Circle cx="73" cy="25" r="14" fill={c.sun} />
      <Path
        d="M47 81 C48 69 48 59 46 51 L34 40 L37 37 L49 48 L60 35 L63 38 L52 52 C52 62 53 71 54 81Z"
        fill={c.trunk}
      />
      <Path
        d="M48 12 C39 12 33 18 31 26 C23 24 16 32 18 41 C12 49 18 59 28 61 C31 69 41 71 49 66 C57 71 67 68 71 60 C81 61 87 52 82 43 C87 33 78 25 68 26 C65 17 57 12 48 12Z"
        fill={c.tree}
      />
      <Path
        d="M25 39 C26 31 34 28 41 31 C44 24 52 22 58 27 C66 23 74 29 74 37 C81 48 72 59 61 57 C54 65 42 62 39 55 C28 58 22 49 25 39Z"
        fill={c.treeHighlight}
      />
      <Path
        d="M29 39 C34 32 42 33 46 38 C51 31 60 31 64 38 C71 36 77 43 74 50 C70 57 61 57 57 53 C51 60 42 57 39 52 C32 55 26 48 29 39Z"
        fill={c.treeLight}
      />
      <Path d="M34 36 Q39 31 44 34" fill="none" stroke={c.treeStroke} strokeWidth="1.2" strokeLinecap="round" opacity={0.8} />
      <Path d="M15 82 Q50 75 85 82" fill="none" stroke={c.fieldLine} strokeWidth="2" strokeLinecap="round" />
      <Path d="M24 86 Q50 81 76 86" fill="none" stroke={c.fieldLineSoft} strokeWidth="1.5" strokeLinecap="round" />
    </Svg>
  );
}

export function BrandRow({ size = 40 }: { size?: number }) {
  const styles = useThemeStyles(makeStyles);
  return (
    <View style={styles.row}>
      <BrandMark size={size} />
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{brand.name}</Text>
        <Text style={styles.tag} numberOfLines={1}>{brand.tagline}</Text>
      </View>
    </View>
  );
}

const makeStyles = defineStyles((c) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  title: { color: c.deepGreen, fontSize: 19, fontWeight: '800', letterSpacing: -0.35 },
  tag: { color: c.muted, fontSize: 11, marginTop: 1 },
}));
