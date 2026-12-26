import React, { useState } from 'react';
import {StyleSheet, Text, View} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  ORDER_TRANSITIONS,
  formatCurrency,
  formatDate,
  formatDateTime,
  type ColorTokens
} from '@agriconnect/shared';
import { getApi } from '@agriconnect/supabase';
import {
  Banner,
  Button,
  Card,
  ErrorState,
  KeyValue,
  OrderStatusBadge,
  OrderTimeline,
  PaymentBadge,
  RemoteImage,
  Screen,
  SectionTitle,
  SkeletonList,
  SourceBadge,
  TextArea,
  TopBar,
  colors,
  errorMessage,
  generateAndSaveInvoice,
  radius,
  spacing,
  typography,
  useApiMutation,
  useOrder,
  StaffOrderScreen,
  useProfile,
  useToast,
  useThemeStyles,
  defineStyles
} from '@/ui';

function FarmerOrderDetailsScreen() {
  const styles = useThemeStyles(makeStyles);
  const params = useLocalSearchParams<{ id?: string; placed?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const placed = typeof params.placed === 'string' ? params.placed : undefined;
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const order = useOrder(id || undefined);
  const o = order.data;
  const [showCancel, setShowCancel] = useState(false);
  const [reason, setReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);

  const cancelMutation = useApiMutation(
    (vars: { orderId: string; reason: string }) => getApi().orders.cancelOrderById(vars.orderId, vars.reason, profile),
    {
      onSuccess: () => {
        toast('Order cancelled. Reserved stock has been released.', 'success');
        setShowCancel(false);
        setReason('');
      },
    },
  );

  if (order.isLoading) {
    return (
      <Screen>
        <TopBar title="Order details" profileId={profile.id} onBack={() => router.back()} showCart={false} />
        <SkeletonList count={3} />
      </Screen>
    );
  }

  if (order.isError || !o) {
    return (
      <Screen>
        <TopBar title="Order details" profileId={profile.id} onBack={() => router.back()} showCart={false} />
        <ErrorState title="Order not found" message={order.error?.message ?? 'This order may not be visible to your account.'} onRetry={() => void order.refetch()} />
      </Screen>
    );
  }

  const canCancel = (ORDER_TRANSITIONS[o.status] ?? []).includes('cancelled');
  const itemCount = o.items.reduce((s, i) => s + i.qty, 0);

  const confirmCancel = async () => {
    if (reason.trim().length < 5) {
      setCancelError('Please share a short reason (at least 5 characters).');
      return;
    }
    setCancelError(null);
    try {
      await cancelMutation.mutateAsync({ orderId: o.id, reason });
    } catch (e) {
      setCancelError(e instanceof Error ? e.message : 'Could not cancel this order');
    }
  };

  return (
    <Screen>
      <TopBar title={o.order_no} subtitle={formatDateTime(o.created_at)} profileId={profile.id} onBack={() => router.back()} showCart={false} />

      <Button
        title="Save Invoice (PDF)"
        icon="print-outline"
        variant="secondary"
        size="sm"
        style={{ marginTop: spacing.md }}
        onPress={async () => {
          try {
            const path = await generateAndSaveInvoice(o);
            toast(`Invoice saved to ${path}`, 'success');
          } catch (e) {
            toast(errorMessage(e), 'error');
          }
        }}
      />

      {placed ? <Banner tone="success" title="Order placed successfully" message="Stock has been reserved for you. Your Channel Partner will review and deliver your order. Pay cash on delivery." /> : null}

      <Card style={{ marginTop: spacing.md }}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={typography.label}>Order status</Text>
            <View style={{ marginTop: 6, alignSelf: 'flex-start' }}>
              <OrderStatusBadge status={o.status} />
            </View>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={typography.label}>Order total (COD)</Text>
            <Text style={[typography.h2, { marginTop: 4 }]}>{formatCurrency(o.total)}</Text>
          </View>
        </View>
        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.md }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <PaymentBadge status={o.payment_status} />
          <SourceBadge source={o.source} />
        </View>
        {o.status === 'on_hold' ? (
          <Text style={[typography.small, { marginTop: 8, color: colors.warning, fontWeight: '600' }]}>
            <Ionicons name="pause-circle-outline" size={13} color={colors.warning} /> On hold — the branch will contact you before processing.
          </Text>
        ) : null}
        {o.status === 'payment_pending' ? (
          <Text style={[typography.small, { marginTop: 8, color: colors.danger, fontWeight: '600' }]}>
            <Ionicons name="cash-outline" size={13} color={colors.danger} /> Delivered — please pay {formatCurrency(o.total)} in cash to your Channel Partner.
          </Text>
        ) : null}
        {o.status === 'payment_confirmed' || o.payment_status === 'collected' ? (
          <Text style={[typography.small, { marginTop: 8, color: colors.primaryDark, fontWeight: '600' }]}>
            <Ionicons name="checkmark-circle-outline" size={13} color={colors.primary} /> Payment collected. Thank you!
          </Text>
        ) : null}
      </Card>

      <SectionTitle title={`Items (${o.items.length})`} icon="basket-outline" />
      <Card style={{ gap: 12 }}>
        {o.items.map((item) => (
          <View key={item.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <RemoteImage uri={item.image_url} height={52} radius={10} style={{ width: 52 }} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }} numberOfLines={2}>
                {item.product_name}
              </Text>
              <Text style={typography.small}>
                {item.pack_size} · {formatCurrency(item.unit_price)} × {item.qty}
              </Text>
            </View>
            <Text style={{ fontSize: 14.5, fontWeight: '800', color: colors.text }}>{formatCurrency(item.line_total)}</Text>
          </View>
        ))}
      </Card>

      <SectionTitle title="Bill summary" icon="receipt-outline" />
      <Card style={{ gap: 8 }}>
        <KeyValue label={`Subtotal (${itemCount} packs)`} value={formatCurrency(o.subtotal)} />
        {o.discount > 0 ? <KeyValue label="Bulk discount (5%)" value={<Text style={{ color: colors.primary, fontWeight: '700' }}>− {formatCurrency(o.discount)}</Text>} /> : null}
        <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 2 }} />
        <KeyValue label="Total payable (COD)" value={formatCurrency(o.total)} strong />
      </Card>

      <SectionTitle title="Delivery details" icon="location-outline" />
      <Card style={{ gap: 8 }}>
        <KeyValue label="Farmer" value={o.farmer_name} />
        <KeyValue label="Village" value={o.village_name ?? '—'} />
        <KeyValue label="Channel Partner" value={o.channel_partner_name ?? 'Not assigned'} />
        {o.agronomist_name ? <KeyValue label="Agronomist" value={o.agronomist_name} /> : null}
        {o.delivery_address ? (
          <View>
            <Text style={typography.label}>Delivery address</Text>
            <Text style={[typography.body, { color: colors.textSoft, marginTop: 2 }]}>{o.delivery_address}</Text>
          </View>
        ) : null}
      </Card>

      <SectionTitle title="Order timeline" icon="git-commit-outline" />
      <Card>
        <OrderTimeline history={o.history} />
      </Card>

      {canCancel ? (
        <>
          <SectionTitle title="Need to cancel?" icon="close-circle-outline" />
          {!showCancel ? (
            <Button title="Cancel this order" variant="dangerOutline" icon="close-circle-outline" onPress={() => setShowCancel(true)} />
          ) : (
            <Card tone="danger">
              <Text style={[typography.h3, { marginBottom: 8 }]}>Cancel order {o.order_no}</Text>
              <TextArea label="Reason for cancellation" required value={reason} onChangeText={setReason} placeholder="e.g. Ordered the wrong pack size" error={cancelError ?? undefined} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button title="Keep order" variant="outline" onPress={() => { setShowCancel(false); setCancelError(null); }} style={{ flex: 1 }} />
                <Button title="Confirm cancel" variant="danger" loading={cancelMutation.isPending} onPress={confirmCancel} style={{ flex: 1 }} />
              </View>
            </Card>
          )}
        </>
      ) : null}
      <View style={{ height: 20 }} />
    </Screen>
  );
}

export default function OrderDetailsScreen() {
  const profile = useProfile();
  if (profile.role === 'farmer') return <FarmerOrderDetailsScreen />;
  return <StaffOrderScreen />;
}

const makeStyles = defineStyles((c) => ({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
}));
