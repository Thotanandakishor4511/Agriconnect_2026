import React, { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ImageStyle,
  type KeyboardTypeOptions,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  FALLBACK_PRODUCT_IMAGE,
  initials,
  type Tone,
  type ColorTokens
} from '@agriconnect/shared';
import {
  colors,
  radius,
  shadow,
  shadowFloating,
  shadowSoft,
  spacing,
  toneColors,
  typography,
  useThemeStyles,
  defineStyles,
  contentMaxWidth,
  controlHeight
} from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/* ─────────────────────────── Screen & layout ─────────────────────────── */

export interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  padded?: boolean;
  footer?: ReactNode;
  edges?: ('top' | 'bottom')[];
  style?: StyleProp<ViewStyle>;
}

export function Screen({ children, scroll = true, refreshing = false, onRefresh, padded = true, footer, edges = ['top'], style }: ScreenProps) {
  const styles = useThemeStyles(makeStyles);
  // Edge-to-edge Android leaves the 3-button navigation bar transparent; add its
  // bottom inset to scrollable content so buttons/cards never slide under the buttons.
  const insets = useSafeAreaInsets();
  const bottomInset = edges.includes('bottom') ? 0 : insets.bottom;
  const bottomPad = footer ? 110 : Math.max(34, bottomInset + 24);
  const content = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[padded && styles.screenPadded, { paddingBottom: bottomPad }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, padded && styles.screenPadded, { paddingBottom: bottomPad }, style]}>{children}</View>
  );
  return (
    <SafeAreaView edges={edges} style={[styles.safe, style]}>
      <View style={styles.contentColumn}>{content}</View>
      {footer ? <SafeAreaView edges={['bottom']}>{footer}</SafeAreaView> : null}
    </SafeAreaView>
  );
}

export function Header({
  title,
  subtitle,
  onBack,
  right,
  tone = 'plain',
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
  tone?: 'plain' | 'green';
}) {
  const styles = useThemeStyles(makeStyles);
  const green = tone === 'green';
  return (
    <View style={styles.headerRow}>
      {onBack ? (
        <Pressable onPress={onBack} hitSlop={10} style={[styles.backBtn, green && styles.backBtnGreen]} accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={22} color={green ? colors.white : colors.text} />
        </Pressable>
      ) : null}
      <View style={styles.flex}>
        <Text style={[styles.headerTitle, green && { color: colors.white }]} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.headerSub, green && { color: 'rgba(255,255,255,0.82)' }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View style={styles.headerRight}>{right}</View> : null}
    </View>
  );
}

export function Card({
  children,
  style,
  onPress,
  padded = true,
  tone,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  padded?: boolean;
  tone?: 'default' | 'primary' | 'warning' | 'danger' | 'info' | 'flat';
}) {
  const styles = useThemeStyles(makeStyles);
  const toneStyle: ViewStyle | undefined =
    tone === 'primary'
      ? { backgroundColor: colors.primaryLight, borderColor: colors.primaryMid }
      : tone === 'warning'
        ? { backgroundColor: colors.warningLight, borderColor: colors.warningBorder }
        : tone === 'danger'
          ? { backgroundColor: colors.dangerLight, borderColor: colors.dangerBorder }
          : tone === 'info'
            ? { backgroundColor: colors.infoLight, borderColor: colors.infoBorder }
            : tone === 'flat'
              ? { backgroundColor: colors.bgAlt, borderColor: 'transparent', elevation: 0, shadowOpacity: 0, shadowRadius: 0, shadowOffset: { width: 0, height: 0 } }
              : undefined;
  const base = [styles.card, padded ? styles.cardPadded : styles.cardListInset, toneStyle, style];
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [...base, pressed && { opacity: 0.85 }]}>
        {children}
      </Pressable>
    );
  }
  return <View style={base}>{children}</View>;
}

export function SectionTitle({ title, actionLabel, onAction, icon, style }: { title: string; actionLabel?: string; onAction?: () => void; icon?: IconName; style?: StyleProp<ViewStyle> }) {
  const styles = useThemeStyles(makeStyles);
  return (
    <View style={[styles.sectionTitleRow, style]}>
      <View style={styles.rowCenter}>
        {icon ? <Ionicons name={icon} size={17} color={colors.primary} style={{ marginRight: 6 }} /> : null}
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8} style={styles.rowCenter}>
          <Text style={styles.sectionAction}>{actionLabel}</Text>
          <Ionicons name="chevron-forward" size={14} color={colors.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }, style]} />;
}

/* ─────────────────────────── Badges & chips ─────────────────────────── */

export function Badge({ label, tone = 'neutral', icon, size = 'md' }: { label: string; tone?: Tone; icon?: IconName; size?: 'sm' | 'md' }) {
  const styles = useThemeStyles(makeStyles);
  const t = toneColors[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg, borderColor: t.border }, size === 'sm' && styles.badgeSm]}>
      {icon ? <Ionicons name={icon} size={size === 'sm' ? 10 : 12} color={t.fg} style={{ marginRight: 3 }} /> : null}
      <Text style={[styles.badgeText, { color: t.fg }, size === 'sm' && { fontSize: 10.5 }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function Chip({
  label,
  selected = false,
  onPress,
  icon,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
}) {
  const styles = useThemeStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      {icon ? <Ionicons name={icon} size={13} color={selected ? colors.onPrimary : colors.textSoft} style={{ marginRight: 5 }} /> : null}
      <Text style={[styles.chipText, selected && { color: colors.onPrimary, fontWeight: '700' }]}>{label}</Text>
    </Pressable>
  );
}

/** Horizontally scrollable chip row aligned to the screen's content inset. */
export function FilterChipRow({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useThemeStyles(makeStyles);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.filterScroll}
      contentContainerStyle={[styles.filterRow, style]}
    >
      {children}
    </ScrollView>
  );
}

/** Uniform sign-out action used by farmer and staff profiles. */
export function SignOutButton({ onPress, style }: { onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const styles = useThemeStyles(makeStyles);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.signOutBtn, pressed && { opacity: 0.85 }, style]} accessibilityRole="button">
      <Ionicons name="log-out-outline" size={18} color={colors.danger} />
      <Text style={styles.signOutText}>Sign out</Text>
    </Pressable>
  );
}

/* ─────────────────────────── Buttons ─────────────────────────── */

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'dangerOutline';

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  iconRight,
  fullWidth = true,
  style,
}: {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  iconRight?: IconName;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useThemeStyles(makeStyles);
  const isDisabled = disabled || loading;
  const palette: Record<ButtonVariant, { bg: string; fg: string; border: string }> = {
    primary: { bg: colors.primaryButton, fg: colors.onPrimary, border: colors.primaryButton },
    secondary: { bg: colors.primaryLight, fg: colors.primaryDark, border: colors.primaryMid },
    outline: { bg: colors.card, fg: colors.text, border: colors.borderStrong },
    ghost: { bg: 'transparent', fg: colors.primary, border: 'transparent' },
    danger: { bg: colors.danger, fg: colors.white, border: colors.danger },
    dangerOutline: { bg: colors.card, fg: colors.danger, border: colors.dangerBorderStrong },
  };
  const p = palette[variant];
  const height = size === 'lg' ? controlHeight.lg : size === 'sm' ? controlHeight.sm : controlHeight.md;
  const fg = isDisabled ? colors.disabledFg : p.fg;
  const isPrimary = variant === 'primary' && !isDisabled;
  return (
    <Pressable
      onPress={isDisabled ? undefined : onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.btn,
        {
          height,
          backgroundColor: isDisabled ? (variant === 'primary' ? colors.primaryDisabled : colors.neutralLight) : p.bg,
          borderColor: isDisabled ? 'transparent' : p.border,
          paddingHorizontal: size === 'sm' ? 14 : 20,
          opacity: pressed ? 0.9 : 1,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
        isPrimary && styles.btnPrimaryShadow,
        !fullWidth && { alignSelf: 'flex-start' },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} style={{ marginRight: 8 }} />
      ) : icon ? (
        <Ionicons name={icon} size={size === 'sm' ? 15 : 18} color={fg} style={{ marginRight: 8 }} />
      ) : null}
      <Text style={[typography.button, { color: fg, fontSize: size === 'sm' ? 13.5 : 15.5 }]} numberOfLines={1}>
        {title}
      </Text>
      {iconRight && !loading ? <Ionicons name={iconRight} size={16} color={fg} style={{ marginLeft: 6 }} /> : null}
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  badge,
  tone = 'light',
  size = 40,
  accessibilityLabel,
  style,
}: {
  icon: IconName;
  onPress?: () => void;
  badge?: number;
  tone?: 'light' | 'green' | 'dark';
  size?: number;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useThemeStyles(makeStyles);
  const bg = tone === 'green' ? colors.primaryLight : tone === 'dark' ? 'rgba(255,255,255,0.18)' : colors.card;
  const fg = tone === 'dark' ? colors.white : colors.text;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.iconBtn, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg, opacity: pressed ? 0.82 : 1 }, tone === 'light' && styles.iconBtnLight, style]}
    >
      <Ionicons name={icon} size={size * 0.5} color={fg} />
      {badge ? (
        <View style={styles.iconBadge}>
          <Text style={styles.iconBadgeText}>{badge > 9 ? '9+' : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/* ─────────────────────────── Inputs ─────────────────────────── */

export interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  icon?: IconName;
  right?: ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: TextInputProps['style'];
}

export function TextField({ label, error, hint, required, icon, right, containerStyle, inputStyle, multiline, ...rest }: TextFieldProps) {
  const styles = useThemeStyles(makeStyles);
  // NOTE: Do not hold React state keyed to onFocus/onBlur here. On Android 13 (RN 0.88),
  // committing a re-render during TextInput focus makes InputMethodManager call
  // onFinishInputView() immediately after showing the keyboard.
  return (
    <View style={[{ marginBottom: spacing.md }, containerStyle]}>
      {label ? (
        <Text style={styles.fieldLabel}>
          {label}
          {required ? <Text style={{ color: colors.danger }}> *</Text> : null}
        </Text>
      ) : null}
      <View
        style={[
          styles.inputWrap,
          multiline && { minHeight: 104, alignItems: 'flex-start', paddingVertical: 11 },
          error ? { borderColor: colors.danger } : null,
          rest.editable === false && { backgroundColor: colors.neutralLight },
        ]}
      >
        {icon ? <Ionicons name={icon} size={18} color={colors.muted} style={{ marginRight: 8, marginTop: multiline ? 2 : 0 }} /> : null}
        <TextInput
          {...rest}
          multiline={multiline}
          placeholderTextColor={colors.placeholder}
          onFocus={rest.onFocus}
          onBlur={rest.onBlur}
          style={[styles.input, multiline && { minHeight: 76, textAlignVertical: 'top', paddingTop: 0 }, inputStyle]}
        />
        {right}
      </View>
      {error ? <Text style={styles.fieldError}>{error}</Text> : hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

export function TextArea(props: TextFieldProps) {
  return <TextField multiline numberOfLines={4} {...props} />;
}

export interface SelectOption {
  label: string;
  value: string;
  hint?: string;
  disabled?: boolean;
}

export function SelectField({
  label,
  value,
  options,
  onChange,
  placeholder = 'Select…',
  error,
  hint,
  required,
  disabled = false,
  searchable = false,
  icon,
  containerStyle,
}: {
  label?: string;
  value: string | null | undefined;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  disabled?: boolean;
  searchable?: boolean;
  icon?: IconName;
  containerStyle?: StyleProp<ViewStyle>;
}) {
  const styles = useThemeStyles(makeStyles);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const openedAt = useRef(0);
  const openSheet = () => { setQuery(''); openedAt.current = Date.now(); setOpen(true); };
  const closeSheet = () => setOpen(false);
  // On Android, the touch that opens a Modal can land on the freshly mounted
  // backdrop; ignore backdrop taps for a short window after opening.
  const onBackdropPress = () => { if (Date.now() - openedAt.current > 250) closeSheet(); };
  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(q));
  }, [options, query]);
  return (
    <View style={[{ marginBottom: spacing.md }, containerStyle]}>
      {label ? (
        <Text style={styles.fieldLabel}>
          {label}
          {required ? <Text style={{ color: colors.danger }}> *</Text> : null}
        </Text>
      ) : null}
      <Pressable
        onPress={disabled ? undefined : openSheet}
        style={[styles.inputWrap, { justifyContent: 'space-between' }, disabled && { backgroundColor: colors.neutralLight, opacity: 0.7 }, error ? { borderColor: colors.danger } : null]}
        accessibilityRole="button"
      >
        {icon ? <Ionicons name={icon} size={18} color={colors.muted} style={{ marginRight: 8 }} /> : null}
        <Text style={[{ fontSize: 15, flex: 1 }, selected ? { color: colors.text, fontWeight: '600' } : { color: colors.placeholder }]} numberOfLines={1}>
          {selected ? selected.label : placeholder}
        </Text>
        <Ionicons name="chevron-down" size={18} color={colors.muted} />
      </Pressable>
      {error ? <Text style={styles.fieldError}>{error}</Text> : hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
      <Modal visible={open} transparent animationType="slide" onRequestClose={closeSheet}>
        <Pressable style={styles.modalBackdrop} onPress={onBackdropPress}>
          <Pressable style={styles.sheetColumn} onPress={(e) => e.stopPropagation()} accessibilityLabel={label ?? placeholder}>
            <SafeAreaView edges={['bottom']} style={styles.sheet}>
              <View style={styles.sheetHandle} />
              <View style={styles.rowBetween}>
                {label ? <Text style={[typography.h3, { marginBottom: 10 }]}>{label}</Text> : <View />}
                <Pressable onPress={closeSheet} hitSlop={8} accessibilityLabel="Close" style={{ marginBottom: 10 }}>
                  <Ionicons name="close" size={20} color={colors.muted} />
                </Pressable>
              </View>
              {searchable ? (
                <View style={[styles.inputWrap, { marginBottom: 10 }]}>
                  <Ionicons name="search" size={17} color={colors.muted} style={{ marginRight: 8 }} />
                  <TextInput
                    value={query}
                    onChangeText={setQuery}
                    placeholder="Search…"
                    placeholderTextColor={colors.placeholder}
                    style={styles.input}
                    autoFocus
                  />
                </View>
              ) : null}
              <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
                {filtered.length === 0 ? <Text style={[typography.small, { paddingVertical: 16, textAlign: 'center' }]}>No options found</Text> : null}
                {filtered.map((o) => {
                  const active = o.value === value;
                  return (
                    <Pressable
                      key={o.value}
                      disabled={o.disabled}
                      onPress={() => {
                        onChange(o.value);
                        closeSheet();
                      }}
                      style={[styles.optionRow, active && { backgroundColor: colors.primaryLight }, o.disabled && { opacity: 0.4 }]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[{ fontSize: 15, color: colors.text }, active && { color: colors.primaryDark, fontWeight: '700' }]}>{o.label}</Text>
                        {o.hint ? <Text style={typography.small}>{o.hint}</Text> : null}
                      </View>
                      {active ? <Ionicons name="checkmark-circle" size={20} color={colors.primary} /> : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </SafeAreaView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

export function Stepper({
  value,
  onChange,
  min = 0,
  max = 99,
  size = 'md',
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  size?: 'sm' | 'md';
}) {
  const styles = useThemeStyles(makeStyles);
  const dim = size === 'sm' ? 30 : 36;
  return (
    <View style={styles.stepper}>
      <Pressable
        onPress={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        style={[styles.stepperBtn, { width: dim, height: dim, opacity: value <= min ? 0.35 : 1 }]}
        accessibilityLabel="Decrease quantity"
      >
        <Ionicons name="remove" size={size === 'sm' ? 15 : 18} color={colors.primaryDark} />
      </Pressable>
      <Text style={[styles.stepperValue, size === 'sm' && { fontSize: 14, minWidth: 24 }]}>{value}</Text>
      <Pressable
        onPress={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        style={[styles.stepperBtn, { width: dim, height: dim, opacity: value >= max ? 0.35 : 1 }]}
        accessibilityLabel="Increase quantity"
      >
        <Ionicons name="add" size={size === 'sm' ? 15 : 18} color={colors.primaryDark} />
      </Pressable>
    </View>
  );
}

export function Toggle({ value, onChange, label, hint }: { value: boolean; onChange: (v: boolean) => void; label?: string; hint?: string }) {
  const styles = useThemeStyles(makeStyles);
  return (
    <Pressable onPress={() => onChange(!value)} style={[styles.rowBetween, { paddingVertical: 8 }]} accessibilityRole="switch" accessibilityState={{ checked: value }}>
      {label ? (
        <View style={{ flex: 1, paddingRight: 12 }}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>{label}</Text>
          {hint ? <Text style={typography.small}>{hint}</Text> : null}
        </View>
      ) : null}
      <View style={[styles.toggleTrack, value && { backgroundColor: colors.primary }]}>
        <View style={[styles.toggleThumb, value && { transform: [{ translateX: 18 }] }]} />
      </View>
    </Pressable>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  error,
  hint,
  placeholder,
  required,
  prefix,
  containerStyle,
}: {
  label?: string;
  value: string;
  onChange: (text: string) => void;
  error?: string;
  hint?: string;
  placeholder?: string;
  required?: boolean;
  prefix?: string;
  containerStyle?: StyleProp<ViewStyle>;
}) {
  return (
    <TextField
      label={label}
      value={value}
      onChangeText={(t) => onChange(t.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1'))}
      keyboardType={'decimal-pad' as KeyboardTypeOptions}
      placeholder={placeholder}
      error={error}
      hint={hint}
      required={required}
      containerStyle={containerStyle}
      right={prefix ? <Text style={{ color: colors.muted, fontSize: 15, fontWeight: '600' }}>{prefix}</Text> : undefined}
    />
  );
}

/* ─────────────────────────── Feedback & data display ─────────────────────────── */

export function Avatar({ name, uri, size = 44, tone = 'green' }: { name: string; uri?: string | null; size?: number; tone?: 'green' | 'light' }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  if (uri && !failed) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.primaryLight }}
        contentFit="cover"
        transition={150}
        onError={() => setFailed(true)}
        accessibilityLabel={name}
      />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: tone === 'green' ? colors.primaryButton : colors.primaryLight,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: tone === 'green' ? colors.onPrimary : colors.primaryDark, fontWeight: '800', fontSize: size * 0.36 }}>{initials(name) || '?'}</Text>
    </View>
  );
}

export function RemoteImage({
  uri,
  height = 160,
  radius: r = radius.md,
  style,
  contentFit = 'cover',
}: {
  uri?: string | null;
  height?: number;
  radius?: number;
  style?: StyleProp<ImageStyle>;
  contentFit?: 'cover' | 'contain';
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  const source = uri && !failed ? uri : FALLBACK_PRODUCT_IMAGE;
  return (
    <Image
      source={{ uri: source }}
      style={[{ height, borderRadius: r, backgroundColor: colors.primaryLight }, style]}
      contentFit={contentFit}
      transition={200}
      cachePolicy="memory-disk"
      onError={() => setFailed(true)}
    />
  );
}

export function Skeleton({ width = '100%' as const, height = 14, radius: r = 6, style }: { width?: number | `${number}%`; height?: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ width, height, borderRadius: r, backgroundColor: colors.skeleton, opacity: 0.9 }, style]} />;
}

export function SkeletonList({ count = 4, height = 92 }: { count?: number; height?: number }) {
  const styles = useThemeStyles(makeStyles);
  return (
    <View style={{ gap: 12 }}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={[styles.card, styles.cardPadded, { height, justifyContent: 'space-between' }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Skeleton width={40} height={40} radius={20} />
            <View style={{ flex: 1, gap: 6 }}>
              <Skeleton width="60%" height={13} />
              <Skeleton width="40%" height={11} />
            </View>
          </View>
          <Skeleton width="85%" height={11} />
        </View>
      ))}
    </View>
  );
}

export function EmptyState({
  icon = 'leaf-outline',
  title,
  message,
  actionLabel,
  onAction,
  compact = false,
}: {
  icon?: IconName;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
}) {
  const styles = useThemeStyles(makeStyles);
  return (
    <View style={[styles.empty, compact && { paddingVertical: 22 }]}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={28} color={colors.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {message ? <Text style={styles.emptyText}>{message}</Text> : null}
      {actionLabel && onAction ? <Button title={actionLabel} onPress={onAction} size="sm" fullWidth={false} style={{ marginTop: 12, alignSelf: 'center' }} /> : null}
    </View>
  );
}

export function ErrorState({ title = 'Something went wrong', message, onRetry, compact = false }: { title?: string; message?: string; onRetry?: () => void; compact?: boolean }) {
  const styles = useThemeStyles(makeStyles);
  return (
    <View style={[styles.empty, compact && { paddingVertical: 22 }]}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.dangerLight }]}>
        <Ionicons name="cloud-offline-outline" size={28} color={colors.danger} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {message ? <Text style={styles.emptyText}>{message}</Text> : null}
      {onRetry ? <Button title="Try again" icon="refresh" onPress={onRetry} variant="secondary" size="sm" fullWidth={false} style={{ marginTop: 12, alignSelf: 'center' }} /> : null}
    </View>
  );
}

export function LoadingView({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={{ paddingVertical: 48, alignItems: 'center' }}>
      <ActivityIndicator color={colors.primary} size="large" />
      <Text style={[typography.small, { marginTop: 10 }]}>{label}</Text>
    </View>
  );
}

export function Banner({
  tone = 'info',
  icon,
  title,
  message,
  actionLabel,
  onAction,
  style,
}: {
  tone?: 'info' | 'success' | 'warning' | 'danger';
  icon?: IconName;
  title?: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useThemeStyles(makeStyles);
  const map = {
    info: { bg: colors.infoLight, fg: colors.info, icon: 'information-circle' as IconName },
    success: { bg: colors.successLight, fg: colors.primaryDark, icon: 'checkmark-circle' as IconName },
    warning: { bg: colors.warningLight, fg: colors.warning, icon: 'alert-circle' as IconName },
    danger: { bg: colors.dangerLight, fg: colors.danger, icon: 'warning' as IconName },
  }[tone];
  return (
    <View style={[styles.banner, { backgroundColor: map.bg }, style]}>
      <Ionicons name={icon ?? map.icon} size={19} color={map.fg} style={{ marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        {title ? <Text style={{ fontSize: 13.5, fontWeight: '700', color: map.fg }}>{title}</Text> : null}
        <Text style={{ fontSize: 13, color: map.fg, lineHeight: 18, marginTop: title ? 2 : 0 }}>{message}</Text>
        {actionLabel && onAction ? (
          <Pressable onPress={onAction} hitSlop={6} style={{ marginTop: 6 }}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: map.fg }}>{actionLabel} →</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function StatCard({
  label,
  value,
  icon,
  tone = 'green',
  hint,
  onPress,
  compact = false,
}: {
  label: string;
  value: string | number;
  icon?: IconName;
  tone?: 'green' | 'amber' | 'blue' | 'red' | 'purple' | 'neutral';
  hint?: string;
  onPress?: () => void;
  compact?: boolean;
}) {
  const styles = useThemeStyles(makeStyles);
  const toneMap = {
    green: { bg: colors.primaryLight, fg: colors.primary },
    amber: { bg: colors.accentLight, fg: colors.warning },
    blue: { bg: colors.infoLight, fg: colors.info },
    red: { bg: colors.dangerLight, fg: colors.danger },
    purple: { bg: colors.purpleLight, fg: colors.purple },
    neutral: { bg: colors.neutralLight, fg: colors.neutral },
  }[tone];
  const inner = (
    <>
      <View style={styles.rowBetween}>
        <Text style={styles.statLabel} numberOfLines={2}>
          {label}
        </Text>
        {icon ? (
          <View style={[styles.statIcon, { backgroundColor: toneMap.bg }]}>
            <Ionicons name={icon} size={16} color={toneMap.fg} />
          </View>
        ) : null}
      </View>
      <Text style={[styles.statValue, compact && { fontSize: 19 }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {hint ? (
        <Text style={typography.small} numberOfLines={2}>
          {hint}
        </Text>
      ) : null}
    </>
  );
  return onPress ? (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.statCard, { opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
      {inner}
    </Pressable>
  ) : (
    <View style={styles.statCard}>{inner}</View>
  );
}

export function StatGrid({ children, columns = 2 }: { children: ReactNode; columns?: 2 | 3 }) {
  const styles = useThemeStyles(makeStyles);
  const width = columns === 3 ? '31.5%' : '48%';
  return <View style={styles.statGrid}>{React.Children.map(children, (c) => (c ? <View style={{ width }}>{c}</View> : null))}</View>;
}

export function ListRow({
  icon,
  title,
  subtitle,
  right,
  onPress,
  tone = 'green',
  showChevron = true,
  last = false,
}: {
  icon?: IconName;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  tone?: 'green' | 'amber' | 'blue' | 'red' | 'purple' | 'neutral';
  showChevron?: boolean;
  last?: boolean;
}) {
  const styles = useThemeStyles(makeStyles);
  const toneMap = {
    green: { bg: colors.primaryLight, fg: colors.primary },
    amber: { bg: colors.accentLight, fg: colors.warning },
    blue: { bg: colors.infoLight, fg: colors.info },
    red: { bg: colors.dangerLight, fg: colors.danger },
    purple: { bg: colors.purpleLight, fg: colors.purple },
    neutral: { bg: colors.neutralLight, fg: colors.neutral },
  }[tone];
  const body = (
    <View style={[styles.listRow, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
      {icon ? (
        <View style={[styles.listRowIcon, { backgroundColor: toneMap.bg }]}>
          <Ionicons name={icon} size={18} color={toneMap.fg} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={styles.listRowTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={typography.small} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
      {onPress && showChevron ? <Ionicons name="chevron-forward" size={17} color={colors.borderStrong} style={{ marginLeft: 4 }} /> : null}
    </View>
  );
  return onPress ? <Pressable onPress={onPress}>{body}</Pressable> : body;
}

export function KeyValue({ label, value, strong = false }: { label: string; value: ReactNode; strong?: boolean }) {
  const styles = useThemeStyles(makeStyles);
  return (
    <View style={styles.rowBetween}>
      <Text style={{ fontSize: 13.5, color: colors.muted, flex: 1 }}>{label}</Text>
      {typeof value === 'string' || typeof value === 'number' ? (
        <Text style={{ fontSize: strong ? 16 : 14, fontWeight: strong ? '800' : '600', color: strong ? colors.text : colors.textSoft, textAlign: 'right', flexShrink: 1, marginLeft: 12 }}>{value}</Text>
      ) : (
        value
      )}
    </View>
  );
}

export function SegmentedTabs<T extends string>({
  tabs,
  value,
  onChange,
  scrollable = false,
  fill = false,
  style,
}: {
  tabs: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
  scrollable?: boolean;
  fill?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useThemeStyles(makeStyles);
  const wrap = (children: ReactNode) =>
    scrollable ? (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={style} contentContainerStyle={styles.segmentWrap}>
        {children}
      </ScrollView>
    ) : (
      <View style={[styles.segmentWrap, style]}>{children}</View>
    );
  return wrap(
    tabs.map((t) => {
      const active = t.value === value;
      return (
        <Pressable key={t.value} onPress={() => onChange(t.value)} style={[styles.segment, fill && styles.segmentFill, active && styles.segmentActive]} accessibilityRole="tab" accessibilityState={{ selected: active }}>
          <Text style={[styles.segmentText, active && { color: colors.primaryDark, fontWeight: '800' }]} numberOfLines={1}>
            {t.label}
            {t.count !== undefined ? ` (${t.count})` : ''}
          </Text>
        </Pressable>
      );
    }),
  );
}

export function SearchBar({ value, onChange, placeholder = 'Search…', style }: { value: string; onChange: (v: string) => void; placeholder?: string; style?: StyleProp<ViewStyle> }) {
  const styles = useThemeStyles(makeStyles);
  return (
    <View style={[styles.inputWrap, styles.searchWrap, style]}>
      <Ionicons name="search" size={18} color={colors.muted} style={{ marginRight: 8 }} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.placeholder}
        style={styles.input}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
      />
      {value.length > 0 ? (
        <Pressable onPress={() => onChange('')} hitSlop={8} accessibilityLabel="Clear search">
          <Ionicons name="close-circle" size={18} color={colors.borderStrong} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function FAB({ icon = 'add', onPress, label, style }: { icon?: IconName; onPress: () => void; label?: string; style?: StyleProp<ViewStyle> }) {
  const styles = useThemeStyles(makeStyles);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.fab, !label && { width: 56, paddingHorizontal: 0 }, pressed && { opacity: 0.9 }, style]} accessibilityRole="button" accessibilityLabel={label ?? 'Add'}>
      <Ionicons name={icon} size={24} color={colors.onPrimary} />
      {label ? <Text style={{ color: colors.onPrimary, fontWeight: '700', fontSize: 14.5, marginLeft: 6 }}>{label}</Text> : null}
    </Pressable>
  );
}

export function BottomBar({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useThemeStyles(makeStyles);
  // Screen wraps footer in SafeAreaView edges={['bottom']}, so no extra safe-area here.
  return <View style={[styles.bottomBar, style]}>{children}</View>;
}

/* ─────────────────────────── Global toast ─────────────────────────── */

import { createContext, useCallback, useContext } from 'react';

interface ToastState {
  message: string;
  tone: 'success' | 'error' | 'info';
}
const ToastContext = createContext<(message: string, tone?: ToastState['tone']) => void>(() => {});

export function ToastHost({ children }: { children: ReactNode }) {
  const styles = useThemeStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const show = useCallback((message: string, tone: ToastState['tone'] = 'info') => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ message, tone });
    timer.current = setTimeout(() => setToast(null), 3200);
  }, []);
  const palette =
    toast?.tone === 'error'
      ? { bg: colors.toastError, icon: 'alert-circle' as IconName }
      : toast?.tone === 'success'
        ? { bg: colors.primaryButton, icon: 'checkmark-circle' as IconName }
        : { bg: colors.toastInfo, icon: 'information-circle' as IconName };
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast ? (
        <View pointerEvents="none" style={[styles.toastWrap, { bottom: 96 + insets.bottom }]}>
          <View style={[styles.toast, { backgroundColor: palette.bg }]}>
            <Ionicons name={palette.icon} size={18} color={colors.white} style={{ marginRight: 8 }} />
            <Text style={{ color: colors.white, fontSize: 13.5, fontWeight: '600', flex: 1, lineHeight: 18 }}>{toast.message}</Text>
          </View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string') return err;
  return 'Something went wrong. Please try again.';
}

export const makeStyles = defineStyles((c) => ({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: c.bg },
  contentColumn: { flex: 1, width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center' },
  screenPadded: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: 34 },
  screenGrow: { flexGrow: 1 },
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 10, marginBottom: 4 },
  headerTitle: { ...typography.h2 },
  headerSub: { ...typography.small, marginTop: 2 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  backBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center', ...shadowSoft },
  backBtnGreen: { backgroundColor: 'rgba(255,255,255,0.16)', borderColor: 'transparent' },
  card: { backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.cardBorder, ...shadowSoft },
  cardPadded: { padding: spacing.lg },
  cardListInset: { paddingHorizontal: spacing.lg },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.xl, marginBottom: 10 },
  sectionTitle: { ...typography.h3, letterSpacing: -0.2 },
  sectionAction: { fontSize: 12.5, fontWeight: '800', color: c.primary },
  badge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 4.5, borderRadius: radius.full, borderWidth: 1, alignSelf: 'flex-start' },
  badgeSm: { paddingHorizontal: 7, paddingVertical: 2 },
  badgeText: { fontSize: 11.5, fontWeight: '700' },
  chip: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.full, backgroundColor: c.card, borderWidth: 1, borderColor: c.border },
  chipSelected: { backgroundColor: c.primaryButton, borderColor: c.primaryButton, ...shadowSoft },
  chipText: { fontSize: 13, fontWeight: '600', color: c.textSoft },
  filterScroll: { marginHorizontal: -spacing.lg },
  filterRow: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm, alignItems: 'flex-start' },
  signOutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: controlHeight.md, marginTop: spacing.lg, borderRadius: radius.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.dangerBorderStrong },
  signOutText: { fontSize: 15, fontWeight: '700', color: c.danger },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, borderWidth: 1 },
  iconBtn: { alignItems: 'center', justifyContent: 'center' },
  iconBtnLight: { borderWidth: 1, borderColor: c.border, ...shadowSoft },
  btnPrimaryShadow: { shadowColor: c.ctaShadow, shadowOpacity: 0.16, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 3 },
  iconBadge: { position: 'absolute', top: -3, right: -3, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: c.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, borderWidth: 1.5, borderColor: c.bg },
  iconBadgeText: { color: c.white, fontSize: 9.5, fontWeight: '800' },
  fieldLabel: { fontSize: 12.5, fontWeight: '800', color: c.textSoft, marginBottom: 7, letterSpacing: 0.1 },
  inputWrap: { flexDirection: 'row', alignItems: 'center', minHeight: controlHeight.input, borderWidth: 1, borderColor: c.inputBorder, borderRadius: radius.md, backgroundColor: c.card, paddingHorizontal: 14 },
  searchWrap: { borderRadius: radius.full, minHeight: 50, backgroundColor: c.card, paddingHorizontal: 16, ...shadowSoft },
  input: { flex: 1, fontSize: 15, color: c.text, paddingVertical: 0, minHeight: 46 },
  fieldError: { fontSize: 12, color: c.danger, marginTop: 5, fontWeight: '600' },
  fieldHint: { fontSize: 12, color: c.muted, marginTop: 5, lineHeight: 17 },
  modalBackdrop: { flex: 1, backgroundColor: c.overlay, justifyContent: 'flex-end' },
  sheetColumn: { width: '100%', maxWidth: 560, maxHeight: '82%', alignSelf: 'center' },
  sheet: { backgroundColor: c.card, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.xl, paddingBottom: spacing.lg, maxHeight: '100%', ...shadowFloating },
  sheetHandle: { width: 42, height: 5, borderRadius: 3, backgroundColor: c.borderStrong, alignSelf: 'center', marginBottom: 14 },
  optionRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 10, borderRadius: radius.sm },
  stepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: c.primaryLight, borderRadius: radius.full, padding: 3 },
  stepperBtn: { borderRadius: radius.full, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' },
  stepperValue: { minWidth: 30, textAlign: 'center', fontWeight: '800', fontSize: 15, color: c.primaryDark },
  toggleTrack: { width: 44, height: 26, borderRadius: 13, backgroundColor: c.borderStrong, padding: 3, justifyContent: 'center' },
  toggleThumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: c.white, ...shadow },
  empty: { alignItems: 'center', paddingVertical: 38, paddingHorizontal: 22 },
  emptyIcon: { width: 66, height: 66, borderRadius: 24, backgroundColor: c.primaryLight, borderWidth: 1, borderColor: c.primaryMid, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: c.text, textAlign: 'center', letterSpacing: -0.2 },
  emptyText: { fontSize: 13.5, color: c.muted, textAlign: 'center', marginTop: 6, lineHeight: 20 },
  banner: { flexDirection: 'row', gap: 10, padding: 13, borderRadius: radius.md, marginBottom: spacing.md },
  statCard: { backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, padding: 14, marginBottom: 12, gap: 5, ...shadow },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  statLabel: { fontSize: 12.5, color: c.muted, fontWeight: '600', flex: 1, paddingRight: 6 },
  statIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: 24, fontWeight: '800', color: c.text, letterSpacing: -0.5 },
  listRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, gap: 12 },
  listRowIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  listRowTitle: { fontSize: 15, fontWeight: '700', color: c.text },
  segmentWrap: { flexDirection: 'row', backgroundColor: c.bgAlt, borderRadius: radius.md, padding: 4, gap: 4, borderWidth: 1, borderColor: c.border },
  segment: { paddingVertical: 9, paddingHorizontal: 12, borderRadius: radius.sm + 1, alignItems: 'center', justifyContent: 'center' },
  segmentFill: { flex: 1 },
  segmentActive: { backgroundColor: c.card, ...shadowSoft },
  segmentText: { fontSize: 13, fontWeight: '600', color: c.muted },
  fab: { position: 'absolute', right: spacing.lg, bottom: 22, height: 58, paddingHorizontal: 20, borderRadius: 29, backgroundColor: c.primaryButton, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', ...shadowFloating },
  bottomBar: { backgroundColor: c.card, borderTopWidth: 1, borderTopColor: c.border, paddingHorizontal: spacing.lg, paddingTop: 12, paddingBottom: spacing.sm, shadowColor: c.shadow, shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: -6 }, elevation: 12 },
  toastWrap: { position: 'absolute', left: 16, right: 16, bottom: 96, alignItems: 'center' },
  toast: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, paddingVertical: 12, borderRadius: radius.md, maxWidth: 520, width: '100%', ...shadowFloating },
}));
