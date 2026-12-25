import React, { useMemo, useState } from 'react';
import { FlatList, RefreshControl } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { ACTIVE_ORDER_STATUSES, type OrderStatus } from '@agriconnect/shared';
import {
  EmptyState,
  ErrorState,
  OrderCard,
  Screen,
  SegmentedTabs,
  SkeletonList,
  TopBar,
  colors,
  useFarmerByProfile,
  useOrders,
  useProfile,
  useRefresh,
} from '@/ui';

type Filter = 'all' | 'active' | 'delivered' | 'cancelled';

export default function FarmerOrdersScreen() {
  const router = useRouter();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const farmer = useFarmerByProfile(profile.id);
  const [filter, setFilter] = useState<Filter>('all');

  const farmerId = farmer.data?.id;
  const params = useMemo(() => {
    const statuses: OrderStatus[] | undefined =
      filter === 'active'
        ? ([...ACTIVE_ORDER_STATUSES] as OrderStatus[])
        : filter === 'delivered'
          ? ['delivered', 'payment_pending', 'payment_confirmed']
          : filter === 'cancelled'
            ? ['cancelled', 'rejected']
            : undefined;
    return { farmerId, statuses };
  }, [farmerId, filter]);

  const orders = useOrders(params, !!farmerId);
  const all = orders.data ?? [];
  const isReady = !farmer.isLoading && !orders.isLoading && !farmer.isError && !orders.isError && !!farmer.data;

  return (
    <Screen scroll={false}>
      <FlatList
        data={isReady ? all : []}
        keyExtractor={(o) => o.id}
        renderItem={({ item }) => <OrderCard order={item} onPress={() => router.push(`/OrderDetails?id=${item.id}` as Href)} />}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}
        ListHeaderComponent={
          <>
            <TopBar title="My orders" subtitle="Cash on Delivery · Track every order" profileId={profile.id} />
            <SegmentedTabs
              value={filter}
              onChange={setFilter}
              tabs={[
                { value: 'all', label: 'All' },
                { value: 'active', label: 'Active' },
                { value: 'delivered', label: 'Delivered' },
                { value: 'cancelled', label: 'Cancelled' },
              ]}
              style={{ marginBottom: 14 }}
            />
          </>
        }
        ListEmptyComponent={
          farmer.isLoading || orders.isLoading ? (
            <SkeletonList count={4} height={150} />
          ) : farmer.isError || orders.isError ? (
            <ErrorState message={orders.error?.message ?? farmer.error?.message} onRetry={() => void orders.refetch()} />
          ) : !farmer.data ? (
            <EmptyState icon="person-outline" title="Farmer profile missing" message="Please contact your Channel Partner to link your farmer profile." />
          ) : (
            <EmptyState
              icon="receipt-outline"
              title={filter === 'all' ? 'No orders yet' : 'No orders in this view'}
              message={
                filter === 'all'
                  ? 'Order seeds, fertilisers and crop protection from the marketplace. Your Channel Partner delivers to your village.'
                  : 'Try a different filter to see your other orders.'
              }
              actionLabel={filter === 'all' ? 'Browse marketplace' : undefined}
              onAction={filter === 'all' ? () => router.push('/FarmerMarket' as Href) : undefined}
            />
          )
        }
      />
    </Screen>
  );
}
