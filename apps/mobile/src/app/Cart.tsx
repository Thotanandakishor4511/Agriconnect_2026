import React from 'react';
import {Pressable, Text, View} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  DISCOUNT_THRESHOLD,
  computeOrderTotals,
  formatCurrency,
  type ColorTokens
} from '@agriconnect/shared';
import {
  BottomBar,
  Button,
  Card,
  EmptyState,
  KeyValue,
  RemoteImage,
  Screen,
  StaffCartScreen,
  Stepper,
  TopBar,
  colors,
  radius,
  spacing,
  typography,
  useCartStore,
  useProfile,
  useThemeStyles,
  defineStyles
} from '@/ui';

export function CartTotalsCard({ items }: { items: { price: number; qty: number }[] }) {
  const styles = useThemeStyles(makeStyles);
  const totals = computeOrderTotals(items);
  const gap = DISCOUNT_THRESHOLD - totals.subtotal;
  const progress = Math.min(100, Math.round((totals.subtotal / DISCOUNT_THRESHOLD) * 100));
  return (
    <Card style={{ gap: 10 }}>
      <KeyValue label="Subtotal" value={formatCurrency(totals.subtotal)} />
      {totals.discount > 0 ? (
        <KeyValue label="Bulk discount (5%)" value={<Text style={{ color: colors.primary, fontWeight: '800' }}>− {formatCurrency(totals.discount)}</Text>} />
      ) : (
        <View style={{ gap: 6 }}>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.max(8, progress)}%` as `${number}%` }]} />
          </View>
          <Text style={typography.small}>Add {formatCurrency(gap)} more to unlock a 5% discount on your entire order.</Text>
        </View>
      )}
      <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 2 }} />
      <KeyValue label="Order total (Cash on Delivery)" value={formatCurrency(totals.total)} strong />
    </Card>
  );
}

function FarmerCartScreen() {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const profile = useProfile();
  const items = useCartStore((s) => s.items);
  const setQty = useCartStore((s) => s.setQty);
  const removeItem = useCartStore((s) => s.removeItem);
  const farmerName = useCartStore((s) => s.farmerName);

  if (items.length === 0) {
    return (
      <Screen>
        <TopBar title="My cart" onBack={() => router.back()} profileId={profile.id} />
        <EmptyState
          icon="cart-outline"
          title="Your cart is empty"
          message="Browse the marketplace or your crop calendar to add inputs."
          actionLabel="Browse marketplace"
          onAction={() => router.replace('/FarmerMarket' as Href)}
        />
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <BottomBar>
          <Button title="Proceed to checkout" icon="arrow-forward-circle-outline" onPress={() => router.push('/Checkout' as Href)} />
        </BottomBar>
      }
    >
      <TopBar
        title="My cart"
        subtitle={`${items.length} product${items.length === 1 ? '' : 's'}${farmerName ? ` for ${farmerName}` : ''}`}
        onBack={() => router.back()}
        profileId={profile.id}
      />

      {items.map((item) => (
        <Card key={item.variantId} style={{ marginBottom: spacing.md }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <RemoteImage uri={item.imageUrl} height={72} radius={12} style={{ width: 72 }} />
            <View style={{ flex: 1 }}>
              <View style={styles.rowBetween}>
                <Text style={{ fontSize: 14.5, fontWeight: '700', color: colors.text, flex: 1, paddingRight: 6 }} numberOfLines={2}>
                  {item.productName}
                </Text>
                <Pressable onPress={() => removeItem(item.variantId)} hitSlop={8} accessibilityLabel="Remove item">
                  <Ionicons name="trash-outline" size={18} color={colors.danger} />
                </Pressable>
              </View>
              <Text style={typography.small}>
                {item.packSize} · {formatCurrency(item.price)} each
              </Text>
              <View style={[styles.rowBetween, { marginTop: 10 }]}>
                <Stepper value={item.qty} onChange={(q) => setQty(item.variantId, q)} min={0} max={item.maxQty} size="sm" />
                <Text style={{ fontSize: 15.5, fontWeight: '800', color: colors.primaryDark }}>{formatCurrency(item.price * item.qty)}</Text>
              </View>
            </View>
          </View>
        </Card>
      ))}

      <CartTotalsCard items={items} />
      <Text style={[typography.small, { marginTop: 10, textAlign: 'center' }]}>Payment is collected in cash at delivery. No online payment needed.</Text>
    </Screen>
  );
}

export default function CartScreen() {
  const profile = useProfile();
  if (profile.role === 'farmer') return <FarmerCartScreen />;
  return <StaffCartScreen />;
}

const makeStyles = defineStyles((c) => ({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  progressTrack: { height: 7, borderRadius: radius.full, backgroundColor: c.primaryLight, overflow: 'hidden' },
  progressFill: { height: 7, borderRadius: radius.full, backgroundColor: c.primary },
}));
