import React from 'react';
import type { ColorValue } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useNotifications } from './hooks';
import { cartCount, useCartStore } from './store';
import { colors } from './theme';
import { Header, IconButton, type IconName } from './ui';

/** Shared bottom-tab styling so every role's tabs align the same way on all screen sizes. */
export const roleTabBarOptions = {
  headerShown: false,
  tabBarActiveTintColor: colors.primary,
  tabBarInactiveTintColor: colors.muted,
  tabBarHideOnKeyboard: true,
  tabBarStyle: {
    backgroundColor: colors.card,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    height: 68,
    paddingBottom: 10,
    paddingTop: 7,
    shadowColor: colors.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: -5 },
    elevation: 12,
  },
  tabBarLabelStyle: { fontSize: 11, fontWeight: '700' as const, marginTop: 2 },
  tabBarItemStyle: { paddingVertical: 1 },
};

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
        <>
          {showCart ? (
            <IconButton icon="cart-outline" badge={count} onPress={() => router.push('/Cart' as Href)} accessibilityLabel="Open cart" tone={tone === 'green' ? 'dark' : 'light'} />
          ) : null}
          {showBell ? (
            <IconButton icon="notifications-outline" badge={unread} onPress={() => router.push('/Notifications' as Href)} accessibilityLabel="Notifications" tone={tone === 'green' ? 'dark' : 'light'} />
          ) : null}
        </>
      }
    />
  );
}
