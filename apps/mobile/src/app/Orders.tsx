import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { ACTIVE_ORDER_STATUSES, type OrderStatus } from '@agriconnect/shared';
import {
  EmptyState,
  ErrorState,
  OrderCard,
  Screen,
  SearchBar,
  SegmentedTabs,
  SkeletonList,
  TopBar,
  spacing,
  typography,
  useDebounced,
  useOrders,
  useProfile,
  useRefresh,
} from '@agriconnect/mobile-ui';

type Tab = 'active' | 'delivered' | 'all';

const TAB_STATUSES: Record<Tab, OrderStatus[] | undefined> = {
  active: [...ACTIVE_ORDER_STATUSES] as OrderStatus[],
  delivered: ['delivered', 'payment_confirmed'],
  all: undefined,
};

export default function OrdersScreen() {
  const router = useRouter();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const [tab, setTab] = useState<Tab>('active');
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search, 300);
  const params = useMemo(() => ({ agronomistId: profile.id, statuses: TAB_STATUSES[tab], search: debounced }), [profile.id, tab, debounced]);
  const orders = useOrders(params);
  const list = orders.data ?? [];

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar title="Orders in my villages" subtitle="Farmer, Channel Partner and agronomist orders in your villages" profileId={profile.id} onBack={() => router.back()} showCart={false} />
      <SegmentedTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'active', label: 'Active' },
          { value: 'delivered', label: 'Delivered' },
          { value: 'all', label: 'All' },
        ]}
        style={{ marginBottom: 12 }}
      />
      <SearchBar value={search} onChange={setSearch} placeholder="Search order no, farmer, village…" />
      <View style={{ height: spacing.md }} />
      {orders.isLoading ? (
        <SkeletonList count={4} height={170} />
      ) : orders.isError ? (
        <ErrorState message={orders.error?.message} onRetry={() => void orders.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState icon="receipt-outline" title={search ? 'No matching orders' : 'No orders in this view'} message="Orders placed by farmers, channel partners or you in your assigned villages will appear here." />
      ) : (
        <>
          <Text style={[typography.small, { marginBottom: spacing.sm }]}>{list.length} order{list.length === 1 ? '' : 's'}</Text>
          {list.map((o) => (
            <OrderCard key={o.id} order={o} showFarmer onPress={() => router.push(`/OrderDetails?id=${o.id}` as Href)} />
          ))}
        </>
      )}
    </Screen>
  );
}
