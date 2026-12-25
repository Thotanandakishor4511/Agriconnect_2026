import React, { useMemo, useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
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
  colors,
  spacing,
  typography,
  useDebounced,
  useOrders,
  useProfile,
  useRefresh,
} from '@/ui';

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
  const isReady = !orders.isLoading && !orders.isError;

  return (
    <Screen scroll={false}>
      <FlatList
        data={isReady ? list : []}
        keyExtractor={(o) => o.id}
        renderItem={({ item }) => (
          <OrderCard order={item} showFarmer onPress={() => router.push(`/OrderDetails?id=${item.id}` as Href)} />
        )}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}
        ListHeaderComponent={
          <>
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
            {isReady && list.length > 0 ? (
              <Text style={[typography.small, { marginBottom: spacing.sm }]}>{list.length} order{list.length === 1 ? '' : 's'}</Text>
            ) : null}
          </>
        }
        ListEmptyComponent={
          orders.isLoading ? (
            <SkeletonList count={4} height={170} />
          ) : orders.isError ? (
            <ErrorState message={orders.error?.message} onRetry={() => void orders.refetch()} />
          ) : (
            <EmptyState icon="receipt-outline" title={search ? 'No matching orders' : 'No orders in this view'} message="Orders placed by farmers, Channel Partners or you in your assigned villages will appear here." />
          )
        }
      />
    </Screen>
  );
}
