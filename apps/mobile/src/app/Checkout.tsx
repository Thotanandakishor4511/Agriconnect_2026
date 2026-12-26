import React, { useCallback, useMemo, useState } from 'react';
import {Text, View} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import {
  checkoutSchema,
  computeOrderTotals,
  formatCurrency,
  type ColorTokens
} from '@agriconnect/shared';
import { getApi } from '@agriconnect/supabase';
import {
  Banner,
  BottomBar,
  Button,
  Card,
  KeyValue,
  OrderItemsCard,
  Screen,
  SectionTitle,
  SelectField,
  StaffCheckoutScreen,
  TextArea,
  TopBar,
  colors,
  errorMessage,
  spacing,
  typography,
  useCartStore,
  useProfile,
  useToast,
  useVillages,
  useThemeStyles,
  defineStyles
} from '@/ui';
import { CartTotalsCard } from './Cart';

function FarmerCheckoutScreen() {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const villages = useVillages();
  const params = useLocalSearchParams<{ express?: string }>();
  const isExpress = params.express === '1';
  const cartItems = useCartStore((s) => s.items);
  const expressItem = useCartStore((s) => s.expressItem);
  const items = isExpress ? (expressItem ? [expressItem] : []) : cartItems;
  const farmerId = useCartStore((s) => s.farmerId);
  const farmerName = useCartStore((s) => s.farmerName);
  const savedAddress = useCartStore((s) => s.deliveryAddress);
  const savedVillage = useCartStore((s) => s.villageId);

  const [address, setAddress] = useState(savedAddress);
  const [villageId, setVillageId] = useState(savedVillage ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  useFocusEffect(useCallback(() => () => { useCartStore.getState().setExpressItem(null); }, []));

  const villageOptions = useMemo(
    () =>
      (villages.data ?? [])
        .filter((v) => v.is_active)
        .map((v) => ({ label: v.name, value: v.id, hint: `${v.taluka}, ${v.district} · ${v.pincode}` })),
    [villages.data],
  );

  const totals = computeOrderTotals(items);

  const placeOrder = async () => {
    if (!farmerId) {
      setBanner('Your cart is not linked to a farmer profile. Please add items from the marketplace again.');
      return;
    }
    if (items.length === 0) {
      setBanner('Your cart is empty.');
      return;
    }
    const parsed = checkoutSchema.safeParse({ delivery_address: address, village_id: villageId || savedVillage || '' });
    if (!parsed.success) {
      const map: Record<string, string> = {};
      for (const issue of parsed.error.issues) map[String(issue.path[0])] = issue.message;
      setErrors(map);
      return;
    }
    setErrors({});
    setBanner(null);
    setBusy(true);
    try {
      const order = await getApi().orders.placeOrder({
        farmerId,
        source: 'farmer',
        placedByProfileId: profile.id,
        items: items.map((i) => ({ variantId: i.variantId, qty: i.qty })),
        deliveryAddress: parsed.data.delivery_address.trim(),
        villageId: parsed.data.village_id,
      });
      useCartStore.getState().setDelivery({ deliveryAddress: parsed.data.delivery_address.trim(), villageId: parsed.data.village_id });
      if (isExpress) useCartStore.getState().setExpressItem(null);
      else useCartStore.getState().clear();
      toast(`Order ${order.order_no} placed!`, 'success');
      router.replace(`/OrderDetails?id=${order.id}&placed=1` as Href);
    } catch (e) {
      setBanner(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      footer={
        <BottomBar>
          <Button
            title={`Place order · ${formatCurrency(totals.total)} (COD)`}
            icon="checkmark-done-outline"
            onPress={placeOrder}
            loading={busy}
            disabled={items.length === 0}
          />
        </BottomBar>
      }
    >
      <TopBar title="Checkout" subtitle={farmerName ? `Ordering for ${farmerName}` : 'Cash on Delivery'} onBack={() => router.back()} profileId={profile.id} showCart={false} />

      {banner ? <Banner tone="danger" title="Order not placed" message={banner} /> : null}

      <SectionTitle title="Delivery details" icon="location-outline" />
      <Card>
        <SelectField
          label="Delivery village"
          icon="location-outline"
          required
          value={villageId || savedVillage || ''}
          options={villageOptions}
          onChange={setVillageId}
          placeholder={villages.isLoading ? 'Loading villages…' : 'Select village'}
          error={errors.village_id}
          searchable
        />
        <TextArea label="Delivery address" required value={address} onChangeText={setAddress} placeholder="House / Gat number, landmark" error={errors.delivery_address} />
      </Card>

      <SectionTitle title="Order summary" icon="receipt-outline" />
      <OrderItemsCard items={items} />
      <View style={{ height: spacing.md }} />
      <CartTotalsCard items={items} />

      <Card tone="info" style={{ marginTop: spacing.md }}>
        <Text style={[typography.small, { color: colors.info, lineHeight: 18 }]}>
          How it works: stock is reserved for you immediately. Your Channel Partner delivers and collects cash. If the order is rejected or cancelled, the stock is released automatically.
        </Text>
      </Card>
    </Screen>
  );
}

export default function CheckoutScreen() {
  const profile = useProfile();
  if (profile.role === 'farmer') return <FarmerCheckoutScreen />;
  const source = profile.role === 'channel_partner' ? 'channel_partner' : 'agronomist';
  return <StaffCheckoutScreen source={source} />;
}

const makeStyles = defineStyles((c) => ({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
}));
