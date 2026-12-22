import React, { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { getApi } from '@agriconnect/supabase';
import {
  Button,
  EmptyState,
  ErrorState,
  NotificationItem,
  Screen,
  SkeletonList,
  TopBar,
  useMarkAllNotificationsRead,
  useNotifications,
  useProfile,
  useRefresh,
} from '@agriconnect/mobile-ui';

export default function NotificationsScreen() {
  const router = useRouter();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const notifications = useNotifications(profile.id);
  const markAll = useMarkAllNotificationsRead(profile.id);
  const list = notifications.data ?? [];
  const unread = list.filter((n) => !n.is_read).length;

  useEffect(() => {
    // Viewing the inbox marks unread notifications as read once loaded.
    if (notifications.isSuccess && unread > 0) {
      const t = setTimeout(() => {
        void getApi().notifications.markNotificationsReadByProfileId(profile.id).catch(() => undefined);
      }, 1200);
      return () => clearTimeout(t);
    }
  }, [notifications.isSuccess, unread, profile.id]);

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar title="Notifications" subtitle={unread > 0 ? `${unread} unread update${unread === 1 ? '' : 's'}` : 'You are all caught up'} profileId={profile.id} onBack={() => router.back()} showCart={false} showBell={false} />

      {unread > 0 ? (
        <Button title="Mark all as read" variant="secondary" size="sm" icon="checkmark-done-outline" loading={markAll.isPending} onPress={() => markAll.mutate()} style={{ marginBottom: 12 }} />
      ) : null}

      {notifications.isLoading ? (
        <SkeletonList count={5} height={84} />
      ) : notifications.isError ? (
        <ErrorState message={notifications.error?.message} onRetry={() => void notifications.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState icon="notifications-off-outline" title="No notifications yet" message="Order updates, deliveries and agronomist replies will appear here." />
      ) : (
        list.map((n) => <NotificationItem key={n.id} notification={n} />)
      )}
    </Screen>
  );
}
