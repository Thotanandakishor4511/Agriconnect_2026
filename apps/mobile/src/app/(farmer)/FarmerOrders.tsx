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
  errorMessage,
  generateAndSaveInvoice,
  useFarmerByProfile,
  useOrders,
  useProfile,
  useRefresh,
  useToast,
} from '@/ui';

type Filter = 'all' | 'active' | 'delivered' | 'cancelled';

export default function FarmerOrdersScreen() {
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const farmer = useFarmerByProfile(profile.id);
  const [filter, setFilter] = useState<Filter>('active');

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
  // Newest orders first, regardless of the API's default ordering.
  const all = useMemo(
    () => [...(orders.data ?? [])].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    [orders.data],
  );
  const isReady = !farmer.isLoading && !orders.isLoading && !farmer.isError && !orders.isError && !!farmer.data;
  const showBrowse = filter === 'all' || filter === 'active';

  return (
    <Screen scroll={false}>
      <FlatList
        data={isReady ? all : []}
        keyExtractor={(o) => o.id}
        renderItem={({ item }) => (
          <OrderCard
            order={item}
            onPress={() => router.push(`/OrderDetails?id=${item.id}` as Href)}
            onInvoice={async (o) => {
              try {
                const path = await generateAndSaveInvoice(o);
                toast(`Invoice saved to ${path}`, 'success');
              } catch (e) {
                toast(errorMessage(e), 'error');
              }
            }}
          />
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
            <TopBar title="My orders" subtitle="Cash on Delivery · Track every order" profileId={profile.id} />
            <SegmentedTabs
              value={filter}
              onChange={setFilter}
              tabs={[
                { value: 'active', label: 'Active' },
                { value: 'delivered', label: 'Delivered' },
                { value: 'cancelled', label: 'Cancelled' },
                { value: 'all', label: 'All' },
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
              title={filter === 'all' ? 'No orders yet' : filter === 'active' ? 'No active orders' : 'No orders in this view'}
              message={
                filter === 'all'
                  ? 'Order seeds, fertilisers and crop protection from the marketplace. Your Channel Partner delivers to your village.'
                  : filter === 'active'
                    ? 'You have no active orders right now. Browse the marketplace whenever you are ready to order.'
                    : 'Try a different filter to see your other orders.'
              }
              actionLabel={showBrowse ? 'Browse marketplace' : undefined}
              onAction={showBrowse ? () => router.push('/FarmerMarket' as Href) : undefined}
            />
          )
        }
      />
    </Screen>
  );
}
