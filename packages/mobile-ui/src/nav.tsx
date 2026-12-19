import React from 'react';
import { useRouter, type Href } from 'expo-router';
import { useNotifications } from './hooks';
import { cartCount, useCartStore } from './store';
import { Header, IconButton } from './ui';

/**
 * Screen header with notification bell + cart shortcut. Routes `/notifications`
 * and `/cart` exist in every AgriConnect mobile app.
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
            <IconButton icon="cart-outline" badge={count} onPress={() => router.push('/cart' as Href)} accessibilityLabel="Open cart" tone={tone === 'green' ? 'dark' : 'light'} />
          ) : null}
          {showBell ? (
            <IconButton icon="notifications-outline" badge={unread} onPress={() => router.push('/notifications' as Href)} accessibilityLabel="Notifications" tone={tone === 'green' ? 'dark' : 'light'} />
          ) : null}
        </>
      }
    />
  );
}
