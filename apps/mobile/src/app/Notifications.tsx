import React, { useEffect } from 'react';
import { FlatList, RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Button,
  EmptyState,
  ErrorState,
  NotificationItem,
  Screen,
  SkeletonList,
  TopBar,
  colors,
  useMarkAllNotificationsRead,
  useNotifications,
  useProfile,
  useRefresh,
} from '@/ui';

export default function NotificationsScreen() {
  const router = useRouter();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const notifications = useNotifications(profile.id);
  const markAll = useMarkAllNotificationsRead(profile.id);
  const list = notifications.data ?? [];
  const unread = list.filter((n) => !n.is_read).length;
  const isReady = !notifications.isLoading && !notifications.isError;

  useEffect(() => {
    // Viewing the inbox marks unread notifications as read once loaded.
    if (notifications.isSuccess && unread > 0) {
      const t = setTimeout(() => {
        markAll.mutate();
      }, 1200);
      return () => clearTimeout(t);
    }
  }, [notifications.isSuccess, unread, profile.id]);

  return (
    <Screen scroll={false}>
      <FlatList
        data={isReady ? list : []}
        keyExtractor={(n) => n.id}
        renderItem={({ item }) => <NotificationItem notification={item} />}
        showsVerticalScrollIndicator={false}
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
        removeClippedSubviews
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}
        ListHeaderComponent={
          <>
            <TopBar title="Notifications" subtitle={unread > 0 ? `${unread} unread update${unread === 1 ? '' : 's'}` : 'You are all caught up'} profileId={profile.id} onBack={() => router.back()} showCart={false} showBell={false} />
            {unread > 0 ? (
              <Button title="Mark all as read" variant="secondary" size="sm" icon="checkmark-done-outline" loading={markAll.isPending} onPress={() => markAll.mutate()} style={{ marginBottom: 12 }} />
            ) : null}
          </>
        }
        ListEmptyComponent={
          notifications.isLoading ? (
            <SkeletonList count={5} height={84} />
          ) : notifications.isError ? (
            <ErrorState message={notifications.error?.message} onRetry={() => void notifications.refetch()} />
          ) : (
            <EmptyState icon="notifications-off-outline" title="No notifications yet" message="Order updates, deliveries and agronomist replies will appear here." />
          )
        }
      />
    </Screen>
  );
}
