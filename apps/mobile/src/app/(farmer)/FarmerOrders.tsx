import React, { useMemo, useState } from 'react';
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
  useFarmerByProfile,
  useOrders,
  useProfile,
  useRefresh,
} from '@agriconnect/mobile-ui';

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

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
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

      {farmer.isLoading || orders.isLoading ? (
        <SkeletonList count={4} height={150} />
      ) : farmer.isError || orders.isError ? (
        <ErrorState message={orders.error?.message ?? farmer.error?.message} onRetry={() => void orders.refetch()} />
      ) : !farmer.data ? (
        <EmptyState icon="person-outline" title="Farmer profile missing" message="Please contact your channel partner to link your farmer profile." />
      ) : all.length === 0 ? (
        <EmptyState
          icon="receipt-outline"
          title={filter === 'all' ? 'No orders yet' : 'No orders in this view'}
          message={
            filter === 'all'
              ? 'Order seeds, fertilisers and crop protection from the marketplace. Your channel partner delivers to your village.'
              : 'Try a different filter to see your other orders.'
          }
          actionLabel={filter === 'all' ? 'Browse marketplace' : undefined}
          onAction={filter === 'all' ? () => router.push('/FarmerMarket' as Href) : undefined}
        />
      ) : (
        all.map((o) => <OrderCard key={o.id} order={o} onPress={() => router.push(`/OrderDetails?id=${o.id}` as Href)} />)
      )}
    </Screen>
  );
}
