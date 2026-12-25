import React from 'react';
import type { ColorValue } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNotifications } from './hooks';
import { cartCount, useCartStore } from './store';
import { useAppTheme } from './theme';
import { Header, IconButton, type IconName } from './ui';

const baseTabBarStyle = {
  borderTopWidth: 1,
  paddingTop: 7,
  shadowOpacity: 0.07,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: -5 },
  elevation: 12,
};

/**
 * Shared bottom-tab styling with bottom safe-area inset so the tabs are never
 * hidden behind Android's on-screen navigation buttons or the gesture bar.
 */
export function useRoleTabBarOptions() {
  const insets = useSafeAreaInsets();
  const { colors: themeColors } = useAppTheme();
  const bottom = Math.max(insets.bottom, 10);
  return {
    headerShown: false,
    tabBarActiveTintColor: themeColors.primary,
    tabBarInactiveTintColor: themeColors.muted,
    tabBarHideOnKeyboard: true,
    tabBarStyle: {
      ...baseTabBarStyle,
      backgroundColor: themeColors.card,
      borderTopColor: themeColors.border,
      shadowColor: themeColors.shadow,
      height: 58 + bottom,
      paddingBottom: bottom,
    },
    tabBarLabelStyle: { fontSize: 11, fontWeight: '700' as const, marginTop: 2 },
    tabBarItemStyle: { paddingVertical: 1 },
  };
}

export function roleTabIcon(active: IconName, inactive: IconName) {
  return ({ focused, color, size }: { focused: boolean; color: ColorValue; size: number }) => (
    <Ionicons name={focused ? active : inactive} size={focused ? size + 1 : size} color={color === null || typeof color === 'number' ? undefined : color} />
  );
}

/**
 * Screen header with notification bell + cart shortcut. Routes `/Notifications`
 * and `/Cart` are shared stack screens in the unified Agri Connect mobile app.
 */
export function TopBar({
  title,
  subtitle,
  profileId,
  onBack,
  showCart = true,
  showBell = true,
  tone = 'plain',
}: {
  title: string;
  subtitle?: string;
  profileId: string;
  onBack?: () => void;
  showCart?: boolean;
  showBell?: boolean;
  tone?: 'plain' | 'green';
}) {
  const router = useRouter();
  const notifications = useNotifications(showBell ? profileId : undefined);
  const unread = (notifications.data ?? []).filter((n) => !n.is_read).length;
  const count = useCartStore((s) => cartCount(s.items));
  return (
    <Header
      title={title}
      subtitle={subtitle}
      onBack={onBack}
      tone={tone}
      right={
        showCart || showBell ? (
          <>
            {showCart ? (
              <IconButton icon="cart-outline" badge={count} onPress={() => router.push('/Cart' as Href)} accessibilityLabel="Open cart" tone={tone === 'green' ? 'dark' : 'light'} />
            ) : null}
            {showBell ? (
              <IconButton icon="notifications-outline" badge={unread} onPress={() => router.push('/Notifications' as Href)} accessibilityLabel="Notifications" tone={tone === 'green' ? 'dark' : 'light'} />
            ) : null}
          </>
        ) : undefined
      }
    />
  );
}
