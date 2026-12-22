import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import {
  ACTIVE_ORDER_STATUSES,
  type OrderStatus,
} from '@agriconnect/shared';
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

type Tab = 'active' | 'delivery' | 'payment' | 'delivered' | 'all';

const TAB_STATUSES: Record<Tab, OrderStatus[] | undefined> = {
  active: [...ACTIVE_ORDER_STATUSES] as OrderStatus[],
  delivery: ['accepted', 'processing', 'ready_for_delivery', 'out_for_delivery'],
  payment: ['payment_pending'],
  delivered: ['delivered', 'payment_confirmed'],
  all: undefined,
};

export default function ChannelPartnerOrdersScreen() {
  const router = useRouter();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const [tab, setTab] = useState<Tab>('active');
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search, 300);

  const params = useMemo(() => ({ channelPartnerId: profile.id, statuses: TAB_STATUSES[tab], search: debounced }), [profile.id, tab, debounced]);
  const orders = useOrders(params);
  const list = orders.data ?? [];

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar title="Orders & delivery" subtitle="Accept, pack, deliver and collect COD" profileId={profile.id} />
      <SegmentedTabs
        value={tab}
        onChange={setTab}
        scrollable
        tabs={[
          { value: 'active', label: 'Active' },
          { value: 'delivery', label: 'To deliver' },
          { value: 'payment', label: 'Payment pending' },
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
        <EmptyState
          icon="car-outline"
          title={search ? 'No matching orders' : 'No orders in this view'}
          message={
            tab === 'payment'
              ? 'Orders delivered with payment pending will appear here so you can collect cash and confirm.'
              : 'When farmers in your villages place orders they show up here for review and delivery.'
          }
        />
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
