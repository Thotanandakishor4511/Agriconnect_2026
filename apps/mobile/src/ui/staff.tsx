import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import {
  ACTIVE_ORDER_STATUSES,
  CONSULTATION_STATUS_LABELS,
  CONSULTATION_STATUS_TONES,
  CONSULTATION_TYPE_LABELS,
  DISCOUNT_THRESHOLD,
  ORDER_STATUS_LABELS,
  ORDER_TRANSITIONS,
  REPORT_RANGES,
  REPORT_RANGE_LABELS,
  ROLE_LABELS,
  farmersRouteForRole,
  marketRouteForRole,
  computeOrderTotals,
  currentSeasonLabel,
  formatCurrency,
  formatDate,
  formatDateTime,
  toDateKey,
  visitReportSchema,
  type CommissionStatus,
  type ConsultationRow,
  type OrderStatus,
  type OrderWithRelations,
  type Profile,
  type ReportRange,
  type VisitReportValues,
  type ColorTokens
} from '@agriconnect/shared';
import { getApi } from '@agriconnect/supabase';
import { AppearanceSection } from './appearance';
import {
  useApiMutation,
  useAttendanceList,
  useCommissionRules,
  useCommissionSummary,
  useConsultationsList,
  useDebounced,
  useOrder,
  useProduct,
  useProducts,
  useCategories,
  useQueriesList,
  useRefresh,
  useTodayAttendance,
  useVillages,
  useVisitReports,
  useVisitSchedules,
} from './hooks';
import { addVariantToCart, useAuthStore, useCartStore } from './store';
import { useProfile } from './providers';
import {
  colors,
  radius,
  spacing,
  typography,
  useThemeStyles,
  defineStyles
} from './theme';
import {
  Avatar,
  Badge,
  Banner,
  BottomBar,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  KeyValue,
  ListRow,
  RemoteImage,
  FilterChipRow,
  Screen,
  SignOutButton,
  SearchBar,
  SectionTitle,
  SegmentedTabs,
  SelectField,
  Skeleton,
  SkeletonList,
  StatCard,
  StatGrid,
  Stepper,
  TextArea,
  TextField,
  useToast,
} from './ui';
import { TopBar } from './nav';
import {
  AttendancePanel,
  CommissionEntryRow,
  CommissionRuleRow,
  CommissionSummaryCard,
  OrderItemsCard,
  OrderStatusBadge,
  OrderTimeline,
  PaymentBadge,
  ProductCard,
  QueryCard,
  ScheduleCard,
  SourceBadge,
  VisitReportCard,
} from './domain';

/* ─────────────────────────── Marketplace (staff) ─────────────────────────── */

function CartContextGate() {
  const router = useRouter();
  const profile = useProfile();
  return (
    <Screen>
      <TopBar title="Place order for farmer" subtitle="Select the farmer first, then add products" profileId={profile.id} onBack={() => router.back()} />
      <EmptyState
        icon="person-add-outline"
        title="No farmer selected"
        message="Orders placed by staff must be linked to a farmer from your villages. Go to Farmers, open a farmer and tap “New order”."
        actionLabel="Choose a farmer"
        onAction={() => router.replace(farmersRouteForRole(profile.role) as Href)}
      />
    </Screen>
  );
}

export function StaffMarketScreen() {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const debounced = useDebounced(search, 300);
  const categories = useCategories();
  const products = useProducts({ search: debounced, categoryId: categoryId || undefined, inStockOnly });
  useFocusEffect(useCallback(() => { void products.refetch(); }, [products.refetch]));
  const farmerId = useCartStore((s) => s.farmerId);
  const farmerName = useCartStore((s) => s.farmerName);
  const cartItems = useCartStore((s) => s.items);
  const count = products.data?.length ?? 0;

  if (!farmerId) return <CartContextGate />;

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar title="Marketplace" subtitle={`Ordering for ${farmerName ?? 'farmer'} · COD`} profileId={profile.id} onBack={() => router.back()} />
      {!profile.is_active ? <Banner tone="warning" message="Your account is inactive. You can browse but not place orders." /> : null}
      <SearchBar value={search} onChange={setSearch} placeholder="Search seeds, fertilisers, pesticides…" />
      <FilterChipRow>
        <Chip label="All categories" selected={!categoryId} onPress={() => setCategoryId('')} />
        {(categories.data ?? []).map((c) => (
          <Chip key={c.id} label={c.name} selected={categoryId === c.id} onPress={() => setCategoryId(categoryId === c.id ? '' : c.id)} />
        ))}
      </FilterChipRow>
      <View style={[styles.rowBetween, { marginBottom: spacing.md }]}>
        <Text style={typography.small}>{products.isLoading ? 'Loading products…' : `${count} product${count === 1 ? '' : 's'}`}</Text>
        <Chip label="In Stock" icon={inStockOnly ? 'checkmark-circle' : 'ellipse-outline'} selected={inStockOnly} onPress={() => setInStockOnly((v) => !v)} />
      </View>
      {products.isLoading ? (
        <SkeletonList count={4} height={210} />
      ) : products.isError ? (
        <ErrorState message={products.error?.message} onRetry={() => void products.refetch()} />
      ) : count === 0 ? (
        <EmptyState icon="storefront-outline" title="No products found" message="Try a different search or clear the filters." actionLabel="Clear filters" onAction={() => { setSearch(''); setCategoryId(''); setInStockOnly(false); }} />
      ) : (
        <View style={styles.grid}>
          {(products.data ?? []).map((p) => {
            // Track one concrete variant per card: prefer a variant already in the cart,
            // otherwise the cheapest in-stock variant, so + / − and stock limits always agree.
            const inCart = cartItems.find((i) => i.productId === p.id);
            const variant =
              (inCart ? p.variants.find((v) => v.id === inCart.variantId) : undefined) ??
              [...p.variants].filter((v) => v.in_stock).sort((a, b) => a.price - b.price)[0];
            const cartQty = variant ? cartItems.find((i) => i.variantId === variant.id)?.qty ?? 0 : 0;
            return (
              <ProductCard
                key={p.id}
                product={p}
                qty={cartQty}
                maxQty={variant?.available_qty ?? 0}
                onPress={() => router.push(`/ProductDetails?id=${p.id}` as Href)}
                onIncrement={() => {
                  if (!variant) {
                    toast('This product is out of stock', 'error');
                    return;
                  }
                  const result = addVariantToCart(variant, p, 1);
                  if (!result.ok) toast(result.message, 'error');
                }}
                onDecrement={() => {
                  if (variant) useCartStore.getState().setQty(variant.id, cartQty - 1);
                }}
              />
            );
          })}
        </View>
      )}
    </Screen>
  );
}

export function StaffProductScreen() {
  const styles = useThemeStyles(makeStyles);
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const product = useProduct(id || undefined);
  const p = product.data;
  const [variantId, setVariantId] = useState('');
  const [imageIndex, setImageIndex] = useState(0);
  const farmerId = useCartStore((s) => s.farmerId);
  const farmerName = useCartStore((s) => s.farmerName);
  const cartItems = useCartStore((s) => s.items);

  const selected = useMemo(() => {
    if (!p) return undefined;
    return p.variants.find((v) => v.id === variantId) ?? p.variants.find((v) => v.in_stock) ?? p.variants[0];
  }, [p, variantId]);

  useEffect(() => { setImageIndex(0); setVariantId(''); }, [id]);
  useFocusEffect(useCallback(() => { void product.refetch(); }, [product.refetch]));

  if (product.isLoading) {
    return (
      <Screen>
        <TopBar title="Product" profileId={profile.id} onBack={() => router.back()} />
        <Skeleton height={240} radius={16} />
        <Skeleton width="70%" height={22} style={{ marginTop: 16 }} />
      </Screen>
    );
  }
  if (product.isError || !p) {
    return (
      <Screen>
        <TopBar title="Product" profileId={profile.id} onBack={() => router.back()} />
        <ErrorState title="Product not found" message={product.error?.message} onRetry={() => void product.refetch()} />
      </Screen>
    );
  }
  const inStock = !!selected?.in_stock;
  const safeImageIndex = Math.min(imageIndex, Math.max(0, p.images.length - 1));
  const maxQty = selected?.available_qty ?? 0;
  const cartQty = cartItems.find((i) => i.variantId === selected?.id)?.qty ?? 0;
  const remaining = Math.max(0, maxQty - cartQty);
  const canAdd = inStock && remaining > 0;

  // Single state = cart store. + / − and Add to cart stay on the cart;
  // Buy now uses a transient express item and never changes the cart.
  const add = (): boolean => {
    if (!selected || !inStock) return false;
    if (!farmerId) {
      toast('Select a farmer before adding products', 'error');
      router.replace(farmersRouteForRole(profile.role) as Href);
      return false;
    }
    if (cartQty > 0) {
      router.push('/Cart' as Href);
      return true;
    }
    const result = addVariantToCart(selected, p, 1);
    toast(
      result.ok ? `${result.added} × ${p.name} added for ${farmerName ?? 'farmer'}` : result.message,
      result.ok ? 'success' : 'error',
    );
    return result.ok;
  };

  const buyNow = () => {
    if (!selected || !inStock || !farmerId) {
      toast('Select a farmer before buying', 'error');
      router.replace(farmersRouteForRole(profile.role) as Href);
      return;
    }
    const liveQty = useCartStore.getState().items.find((i) => i.variantId === selected.id)?.qty ?? 0;
    if (selected.available_qty - liveQty < 1) {
      toast(`Maximum available quantity (${selected.available_qty}) is already in the cart`, 'error');
      return;
    }
    useCartStore.getState().setExpressItem({
      variantId: selected.id,
      productId: p.id,
      productName: p.name,
      packSize: selected.pack_size,
      price: selected.price,
      imageUrl: p.images[0] ?? null,
      maxQty: selected.available_qty,
      qty: 1,
    });
    router.push('/Checkout?express=1' as Href);
  };

  const changeQty = (next: number) => {
    if (!selected) return;
    if (next > cartQty) {
      if (!farmerId) {
        toast('Select a farmer before adding products', 'error');
        router.replace(farmersRouteForRole(profile.role) as Href);
        return;
      }
      const result = addVariantToCart(selected, p, 1);
      if (!result.ok) toast(result.message, 'error');
    } else useCartStore.getState().setQty(selected.id, next);
  };

  return (
    <Screen
      footer={
        <BottomBar>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button
              title={cartQty > 0 ? 'Go to cart' : !canAdd && inStock ? 'Max in cart' : farmerId ? 'Add to cart' : 'Choose farmer first'}
              icon={cartQty > 0 ? 'cart-outline' : 'add-circle-outline'}
              variant="secondary"
              onPress={add}
              disabled={!inStock || (cartQty === 0 && !canAdd)}
              style={{ flex: 1 }}
            />
            <Button title={remaining === 0 && inStock ? 'Max in cart' : 'Buy now'} icon="flash-outline" onPress={buyNow} disabled={!canAdd || !farmerId} style={{ flex: 1 }} />
          </View>
        </BottomBar>
      }
    >
      <TopBar title={p.name} subtitle={p.brand?.name ?? undefined} profileId={profile.id} onBack={() => router.back()} />
      <View style={styles.heroImage}>
        <RemoteImage uri={p.images[safeImageIndex] ?? p.images[0]} height={220} radius={radius.lg} />
        {p.images.length > 1 ? (
          <>
            <Pressable
              onPress={() => setImageIndex((i) => (i - 1 + p.images.length) % p.images.length)}
              accessibilityLabel="Previous image"
              accessibilityRole="button"
              style={[styles.galleryArrow, { left: 10 }]}
            >
              <Ionicons name="chevron-back" size={20} color={colors.text} />
            </Pressable>
            <Pressable
              onPress={() => setImageIndex((i) => (i + 1) % p.images.length)}
              accessibilityLabel="Next image"
              accessibilityRole="button"
              style={[styles.galleryArrow, { right: 10 }]}
            >
              <Ionicons name="chevron-forward" size={20} color={colors.text} />
            </Pressable>
            <View style={styles.galleryCounter}>
              <Text style={styles.galleryCounterText}>{safeImageIndex + 1} / {p.images.length}</Text>
            </View>
          </>
        ) : null}
      </View>
      {p.images.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9, marginTop: 10, paddingVertical: 2 }}>
          {p.images.map((img, i) => (
            <Pressable
              key={`${img}-${i}`}
              onPress={() => setImageIndex(i)}
              accessibilityRole="button"
              accessibilityState={{ selected: i === safeImageIndex }}
              accessibilityLabel={`View image ${i + 1} of ${p.images.length}`}
              style={[styles.thumbWrap, i === safeImageIndex && styles.thumbWrapActive]}
            >
              <RemoteImage uri={img} height={60} radius={radius.sm} style={{ width: 60 }} />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <Card style={{ marginTop: spacing.md }}>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {p.category ? <Badge label={p.category.name} tone="green" size="sm" /> : null}
          {p.brand ? <Badge label={p.brand.name} tone="neutral" size="sm" /> : null}
        </View>
        <Text style={[typography.h2, { marginTop: 8 }]}>{p.name}</Text>
        <Text style={[typography.small, { marginTop: 4 }]}>{p.description}</Text>
      </Card>
      <SectionTitle title="Choose pack size" icon="cube-outline" />
      <View style={{ gap: 8 }}>
        {p.variants.map((v) => {
          const active = selected?.id === v.id;
          return (
            <Pressable key={v.id} onPress={() => setVariantId(v.id)} style={[styles.variantRow, active && { borderColor: colors.primary, backgroundColor: colors.primaryLight }, !v.in_stock && { opacity: 0.7 }]}>
              <View style={[styles.radio, active && { borderColor: colors.primary }]}>{active ? <View style={styles.radioDot} /> : null}</View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{v.pack_size}</Text>
                <Text style={typography.small}>{v.in_stock ? `${v.available_qty} pack${v.available_qty === 1 ? '' : 's'} available` : 'Out of stock'}</Text>
              </View>
              <Text style={{ fontSize: 16, fontWeight: '800', color: colors.primaryDark }}>{formatCurrency(v.price)}</Text>
            </Pressable>
          );
        })}
      </View>
      {inStock && selected ? (
        <Card style={{ marginTop: spacing.md }}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={typography.small}>Quantity in cart</Text>
              <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>
                {cartQty} × {formatCurrency(selected.price)}
                <Text style={typography.small}> · {formatCurrency(selected.price * cartQty)}</Text>
              </Text>
            </View>
            <Stepper value={cartQty} onChange={changeQty} min={0} max={maxQty} />
          </View>
          <Text style={[typography.small, { marginTop: 8, fontWeight: '700', color: cartQty > 0 ? colors.primaryDark : colors.muted }]}>
            {remaining} more available (of {maxQty} total stock)
          </Text>
          {remaining === 0 ? (
            <Text style={[typography.small, { marginTop: 6, fontWeight: '700', color: colors.warning }]}>
              Maximum available quantity is already in your cart. Remove items to buy more.
            </Text>
          ) : null}
          <Text style={[typography.small, { marginTop: 8 }]}>5% bulk discount applies when subtotal crosses {formatCurrency(DISCOUNT_THRESHOLD)}. Payment is cash on delivery only.</Text>
        </Card>
      ) : null}
      {p.composition || p.recommended_dosage || p.usage_instructions ? (
        <>
          <SectionTitle title="Product details" icon="information-circle-outline" />
          <Card style={{ gap: 8 }}>
            {p.composition ? <KeyValue label="Composition" value={p.composition} /> : null}
            {p.recommended_dosage ? <KeyValue label="Dosage" value={p.recommended_dosage} /> : null}
            {p.usage_instructions ? <Text style={[typography.small, { color: colors.textSoft }]}>{p.usage_instructions}</Text> : null}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

export function StaffCartScreen() {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const profile = useProfile();
  const items = useCartStore((s) => s.items);
  const setQty = useCartStore((s) => s.setQty);
  const removeItem = useCartStore((s) => s.removeItem);
  const farmerName = useCartStore((s) => s.farmerName);
  const farmerId = useCartStore((s) => s.farmerId);

  if (!farmerId) return <CartContextGate />;

  if (items.length === 0) {
    return (
      <Screen>
        <TopBar title="Order cart" subtitle={`For ${farmerName ?? 'farmer'}`} onBack={() => router.back()} profileId={profile.id} />
        <EmptyState icon="cart-outline" title="Cart is empty" message={`Add products for ${farmerName ?? 'this farmer'} from the marketplace.`} actionLabel="Browse marketplace" onAction={() => router.replace(marketRouteForRole(profile.role) as Href)} />
      </Screen>
    );
  }

  const totals = computeOrderTotals(items);
  return (
    <Screen
      footer={
        <BottomBar>
          <Button title={`Proceed to checkout · ${formatCurrency(totals.total)}`} icon="arrow-forward-circle-outline" onPress={() => router.push('/Checkout' as Href)} />
        </BottomBar>
      }
    >
      <TopBar title="Order cart" subtitle={`For ${farmerName ?? 'farmer'} · ${items.length} product${items.length === 1 ? '' : 's'}`} onBack={() => router.back()} profileId={profile.id} />
      {items.map((item) => (
        <Card key={item.variantId} style={{ marginBottom: spacing.md }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <RemoteImage uri={item.imageUrl} height={70} radius={12} style={{ width: 70 }} />
            <View style={{ flex: 1 }}>
              <View style={styles.rowBetween}>
                <Text style={{ fontSize: 14.5, fontWeight: '700', color: colors.text, flex: 1, paddingRight: 6 }} numberOfLines={2}>
                  {item.productName}
                </Text>
                <Pressable onPress={() => removeItem(item.variantId)} hitSlop={8} accessibilityLabel="Remove item">
                  <Ionicons name="trash-outline" size={18} color={colors.danger} />
                </Pressable>
              </View>
              <Text style={typography.small}>{item.packSize} · {formatCurrency(item.price)}</Text>
              <View style={[styles.rowBetween, { marginTop: 10 }]}>
                <Stepper value={item.qty} onChange={(q) => setQty(item.variantId, q)} min={0} max={item.maxQty} size="sm" />
                <Text style={{ fontSize: 15.5, fontWeight: '800', color: colors.primaryDark }}>{formatCurrency(item.price * item.qty)}</Text>
              </View>
            </View>
          </View>
        </Card>
      ))}
      <Card style={{ gap: 8 }}>
        <KeyValue label="Subtotal" value={formatCurrency(totals.subtotal)} />
        {totals.discount > 0 ? <KeyValue label="Bulk discount (5%)" value={`− ${formatCurrency(totals.discount)}`} /> : <Text style={typography.small}>Add {formatCurrency(DISCOUNT_THRESHOLD - totals.subtotal)} more for a 5% discount.</Text>}
        <KeyValue label="Total (COD)" value={formatCurrency(totals.total)} strong />
      </Card>
    </Screen>
  );
}

export function StaffCheckoutScreen({ source }: { source: 'channel_partner' | 'agronomist' }) {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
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
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const totals = computeOrderTotals(items);

  useEffect(() => setAddress(savedAddress), [savedAddress]);
  useFocusEffect(useCallback(() => () => { useCartStore.getState().setExpressItem(null); }, []));

  if (!farmerId) return <CartContextGate />;

  const place = async () => {
    if (items.length === 0) {
      setBanner('The cart is empty.');
      return;
    }
    if (address.trim().length < 5) {
      setError('Delivery address must be at least 5 characters');
      return;
    }
    setError(null);
    setBanner(null);
    setBusy(true);
    try {
      const order = await getApi().orders.placeOrder({
        farmerId,
        source,
        placedByProfileId: profile.id,
        items: items.map((i) => ({ variantId: i.variantId, qty: i.qty })),
        deliveryAddress: address.trim(),
        villageId: savedVillage ?? undefined,
        note: note.trim() || undefined,
      });
      if (isExpress) {
        useCartStore.getState().setExpressItem(null);
      } else {
        useCartStore.getState().clear();
        useCartStore.setState({ farmerId: null, farmerName: null, deliveryAddress: '', villageId: null });
      }
      toast(`Order ${order.order_no} placed for ${farmerName ?? 'farmer'}`, 'success');
      router.replace(`/OrderDetails?id=${order.id}&placed=1` as Href);
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not place the order');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      footer={
        <BottomBar>
          <Button title={`Place order · ${formatCurrency(totals.total)} (COD)`} icon="checkmark-done-outline" onPress={() => void place()} loading={busy} disabled={items.length === 0 || !profile.is_active} />
        </BottomBar>
      }
    >
      <TopBar title="Confirm order" subtitle={`For ${farmerName ?? 'farmer'} · source: ${ROLE_LABELS[profile.role]}`} onBack={() => router.back()} profileId={profile.id} showCart={false} />
      {banner ? <Banner tone="danger" title="Order not placed" message={banner} /> : null}
      {!profile.is_active ? <Banner tone="warning" title="Inactive account" message="Your account is inactive. Ask the admin to re-activate it before placing orders." /> : null}
      <SectionTitle title="Delivery" icon="location-outline" />
      <Card>
        <TextArea label="Delivery address" required value={address} onChangeText={setAddress} error={error ?? undefined} placeholder="House / Gat number, landmark" />
        <TextField label="Note for the farmer / branch (optional)" icon="document-text-outline" value={note} onChangeText={setNote} placeholder="e.g. Advised after field visit on 12 Dec" />
      </Card>
      <SectionTitle title="Order summary" icon="receipt-outline" />
      <OrderItemsCard items={items} />
      <View style={{ height: spacing.md }} />
      <Card style={{ gap: 8 }}>
        <KeyValue label="Subtotal" value={formatCurrency(totals.subtotal)} />
        {totals.discount > 0 ? <KeyValue label="Bulk discount (5%)" value={`− ${formatCurrency(totals.discount)}`} /> : null}
        <KeyValue label="Total (COD)" value={formatCurrency(totals.total)} strong />
      </Card>
      <Card tone="info" style={{ marginTop: spacing.md }}>
        <Text style={[typography.small, { color: colors.info, lineHeight: 18 }]}>
          Stock is reserved immediately and deducted when the order is delivered. Commission is generated on delivery for the eligible roles. Cancelling or rejecting releases the reserved stock.
        </Text>
      </Card>
    </Screen>
  );
}

/* ─────────────────────────── Order detail (staff) ─────────────────────────── */

const ADVANCE_LABELS: Partial<Record<OrderStatus, string>> = {
  under_review: 'Start review',
  on_hold: 'Put on hold',
  accepted: 'Accept order',
  processing: 'Start processing',
  ready_for_delivery: 'Mark ready for delivery',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered — cash collected',
  payment_pending: 'Delivered — payment pending',
  payment_confirmed: 'Payment collected & confirm',
  rejected: 'Reject order',
  cancelled: 'Cancel order',
};

function StaffOrderActions({ order, profile }: { order: OrderWithRelations; profile: Profile }) {
  const styles = useThemeStyles(makeStyles);
  const toast = useToast();
  const [note, setNote] = useState('');
  const [cashReceived, setCashReceived] = useState('');
  const [captureConfirmed, setCaptureConfirmed] = useState(false);
  const [showCancel, setShowCancel] = useState<null | 'rejected' | 'cancelled'>(null);
  const [error, setError] = useState<string | null>(null);

  const mutation = useApiMutation(
    (vars: { status: OrderStatus; note?: string; cashReceived?: number }) => {
      const collects = vars.status === 'payment_confirmed' || vars.status === 'delivered';
      const cashNote = collects && vars.cashReceived != null ? `Cash received: ${formatCurrency(vars.cashReceived)}` : '';
      const combinedNote = [vars.note, cashNote].filter(Boolean).join(' · ') || undefined;
      return getApi().orders.updateOrderStatusById({
        orderId: order.id,
        status: vars.status,
        note: combinedNote,
        actor: profile,
        paymentCollected: collects,
      });
    },
    {
      onSuccess: (_data, vars) => {
        toast(`Order moved to "${ORDER_STATUS_LABELS[vars.status]}"`, 'success');
        setNote('');
        setCashReceived('');
        setCaptureConfirmed(false);
        setShowCancel(null);
        setError(null);
      },
    },
  );

  const next = (ORDER_TRANSITIONS[order.status] ?? []).filter((s) => s !== 'cancelled' && s !== 'rejected');
  const collectsPayment = next.some((s) => s === 'delivered' || s === 'payment_confirmed');
  const canCancel = (ORDER_TRANSITIONS[order.status] ?? []).includes('cancelled');
  const canReject = (ORDER_TRANSITIONS[order.status] ?? []).includes('rejected');

  if (next.length === 0 && !canCancel && !canReject) {
    return (
      <Card tone="flat">
        <Text style={typography.small}>This order is closed ({ORDER_STATUS_LABELS[order.status]}). No further status changes are possible.</Text>
      </Card>
    );
  }

  const run = async (status: OrderStatus, withNote?: string) => {
    setError(null);
    const isTerminal = status === 'cancelled' || status === 'rejected';
    if (!isTerminal && !captureConfirmed) {
      setError('Please tick the capture confirmation before updating the status.');
      return;
    }
    const collects = status === 'payment_confirmed' || status === 'delivered';
    const amount = Number(cashReceived.replace(/[^0-9.]/g, ''));
    if (collects && (!Number.isFinite(amount) || amount < order.total)) {
      setError(`Enter cash received of at least ${formatCurrency(order.total)} before marking payment collected.`);
      return;
    }
    try {
      await mutation.mutateAsync({ status, note: withNote, cashReceived: collects ? amount : undefined });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update order');
    }
  };

  return (
    <>
      {next.length > 0 ? (
        <Card style={{ marginBottom: spacing.md }}>
          <Text style={[typography.h3, { marginBottom: 4 }]}>Update status</Text>
          <Text style={[typography.small, { marginBottom: 10 }]}>
            {order.status === 'out_for_delivery'
              ? 'Choose how the delivery was completed. Delivery deducts reserved stock and generates commissions.'
              : order.status === 'payment_pending'
                ? 'Confirm that the COD cash has been collected from the farmer.'
                : 'Move the order to the next stage. The farmer is notified automatically.'}
          </Text>
          <TextField label="Note (optional, visible in timeline)" icon="chatbox-ellipses-outline" value={note} onChangeText={setNote} placeholder="e.g. Packed and handed to delivery" />
          {collectsPayment ? (
            <TextField
              label="Cash received from farmer (₹)"
              required
              icon="cash-outline"
              value={cashReceived}
              onChangeText={(t) => { setCashReceived(t.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 10)); setError(null); }}
              placeholder={String(order.total)}
              keyboardType="decimal-pad"
            />
          ) : null}
          <Pressable
            onPress={() => { setCaptureConfirmed((v) => !v); setError(null); }}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: captureConfirmed }}
            style={styles.captureRow}
          >
            <Ionicons name={captureConfirmed ? 'checkbox' : 'square-outline'} size={20} color={captureConfirmed ? colors.primary : colors.muted} />
            <Text style={typography.small}>Capture &amp; confirm this status update (required)</Text>
          </Pressable>
          <View style={{ gap: 8 }}>
            {next.map((s) => (
              <Button
                key={s}
                title={ADVANCE_LABELS[s] ?? `Mark ${ORDER_STATUS_LABELS[s]}`}
                icon={s === 'delivered' ? 'checkmark-done-outline' : s === 'payment_confirmed' ? 'cash-outline' : s === 'on_hold' ? 'pause-circle-outline' : 'arrow-forward-circle-outline'}
                variant={s === 'on_hold' || s === 'payment_pending' ? 'outline' : 'primary'}
                loading={mutation.isPending}
                onPress={() => void run(s, note.trim() || undefined)}
              />
            ))}
          </View>
          {error && !showCancel ? <Text style={styles.actionError}>{error}</Text> : null}
        </Card>
      ) : null}

      {canCancel || canReject ? (
        !showCancel ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: spacing.md }}>
            {canReject ? <Button title="Reject order" variant="dangerOutline" icon="close-circle-outline" onPress={() => { setShowCancel('rejected'); setError(null); }} style={{ flexGrow: 1, minWidth: 130 }} /> : null}
            {canCancel ? <Button title="Cancel order" variant="dangerOutline" icon="ban-outline" onPress={() => { setShowCancel('cancelled'); setError(null); }} style={{ flexGrow: 1, minWidth: 130 }} /> : null}
          </View>
        ) : (
          <Card tone="danger" style={{ marginBottom: spacing.md }}>
            <Text style={[typography.h3, { marginBottom: 6 }]}>{showCancel === 'rejected' ? 'Reject this order' : 'Cancel this order'}</Text>
            <Text style={[typography.small, { marginBottom: 8 }]}>Reserved stock will be released back to available inventory.</Text>
            <TextArea label="Reason (required)" required value={note} onChangeText={setNote} placeholder="e.g. Farmer requested cancellation / product unavailable" error={error ?? undefined} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Back" variant="outline" onPress={() => { setShowCancel(null); setNote(''); setError(null); }} style={{ flex: 1 }} />
              <Button
                title={showCancel === 'rejected' ? 'Confirm rejection' : 'Confirm cancellation'}
                variant="danger"
                loading={mutation.isPending}
                onPress={() => {
                  if (note.trim().length < 5) {
                    setError('Please add a reason (at least 5 characters)');
                    return;
                  }
                  void run(showCancel, note.trim());
                }}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        )
      ) : null}
    </>
  );
}

export function StaffOrderScreen() {
  const styles = useThemeStyles(makeStyles);
  const params = useLocalSearchParams<{ id?: string; placed?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const placed = typeof params.placed === 'string' ? params.placed : undefined;
  const router = useRouter();
  const profile = useProfile();
  const order = useOrder(id || undefined);
  const o = order.data;
  const isStaff = profile.role !== 'farmer';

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
        <ErrorState title="Order not found" message={order.error?.message ?? 'This order is outside your assigned villages.'} onRetry={() => void order.refetch()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <TopBar title={o.order_no} subtitle={formatDateTime(o.created_at)} profileId={profile.id} onBack={() => router.back()} showCart={false} />
      {placed ? <Banner tone="success" title="Order placed" message="Stock is reserved and the order has been sent to the Channel Partner for review." /> : null}

      <Card style={{ marginTop: spacing.md }}>
        <View style={styles.rowBetween}>
          <OrderStatusBadge status={o.status} />
          <PaymentBadge status={o.payment_status} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          {isStaff ? <SourceBadge source={o.source} /> : null}
          <Text style={typography.small}>Placed by {o.placed_by_name ?? (o.source === 'farmer' ? 'Farmer' : 'Staff')}</Text>
        </View>
        <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 12 }} />
        <View style={styles.rowCenter}>
          <Avatar name={o.farmer_name} size={40} />
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{o.farmer_name}</Text>
            <Text style={typography.small}>{o.village_name ?? '—'} · +91 {o.farmer_phone}</Text>
          </View>
          <Pressable onPress={() => void Linking.openURL(`tel:+91${o.farmer_phone}`)} style={styles.callBtn} accessibilityLabel="Call farmer">
            <Ionicons name="call" size={18} color={colors.primary} />
          </Pressable>
        </View>
        {o.delivery_address ? (
          <Text style={[typography.small, { marginTop: 10, color: colors.textSoft }]}>
            <Text style={{ fontWeight: '700' }}>Deliver to: </Text>
            {o.delivery_address}
          </Text>
        ) : null}
        {o.status === 'payment_pending' ? (
          <Text style={[typography.small, { marginTop: 8, color: colors.danger, fontWeight: '700' }]}>
            Collect {formatCurrency(o.total)} cash from the farmer and confirm payment below.
          </Text>
        ) : null}
      </Card>

      {isStaff ? (
        <>
          <SectionTitle title="Actions" icon="construct-outline" />
          <StaffOrderActions order={o} profile={profile} />
        </>
      ) : null}

      <SectionTitle title={`Items (${o.items.length})`} icon="basket-outline" />
      <Card style={{ gap: 12 }}>
        {o.items.map((item) => (
          <View key={item.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <RemoteImage uri={item.image_url} height={52} radius={10} style={{ width: 52 }} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }} numberOfLines={2}>
                {item.product_name}
              </Text>
              <Text style={typography.small}>{item.pack_size} · {formatCurrency(item.unit_price)} × {item.qty}</Text>
            </View>
            <Text style={{ fontSize: 14.5, fontWeight: '800', color: colors.text }}>{formatCurrency(item.line_total)}</Text>
          </View>
        ))}
      </Card>

      <SectionTitle title="Bill summary" icon="receipt-outline" />
      <Card style={{ gap: 8 }}>
        <KeyValue label="Subtotal" value={formatCurrency(o.subtotal)} />
        {o.discount > 0 ? <KeyValue label="Bulk discount (5%)" value={<Text style={{ color: colors.primary, fontWeight: '700' }}>− {formatCurrency(o.discount)}</Text>} /> : null}
        <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 2 }} />
        <KeyValue label="Total (COD)" value={formatCurrency(o.total)} strong />
        <KeyValue label="Payment" value={o.payment_status === 'collected' ? 'Collected' : 'Pending (cash on delivery)'} />
      </Card>

      <SectionTitle title="People & routing" icon="people-outline" />
      <Card style={{ gap: 8 }}>
        <KeyValue label="Channel Partner" value={o.channel_partner_name ?? 'Not assigned'} />
        <KeyValue label="Agronomist" value={o.agronomist_name ?? 'Not assigned'} />
        <KeyValue label="Village" value={o.village_name ?? '—'} />
      </Card>

      <SectionTitle title="Order timeline" icon="git-commit-outline" />
      <Card>
        <OrderTimeline history={o.history} />
      </Card>
      <View style={{ height: 20 }} />
    </Screen>
  );
}

/* ─────────────────────────── Commissions (staff) ─────────────────────────── */

export function StaffCommissionsScreen() {
  const router = useRouter();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const [range, setRange] = useState<ReportRange>('yearly');
  const summary = useCommissionSummary(profile.id, range);
  const rules = useCommissionRules();
  const s = summary.data;

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar title="My commissions" subtitle="Earned on delivered orders" profileId={profile.id} onBack={() => router.back()} showCart={false} />
      <SegmentedTabs
        value={range}
        onChange={setRange}
        tabs={REPORT_RANGES.map((r) => ({ value: r, label: REPORT_RANGE_LABELS[r] }))}
        scrollable
        style={{ marginBottom: 14 }}
      />
      {summary.isLoading ? (
        <SkeletonList count={3} height={110} />
      ) : summary.isError || !s ? (
        <ErrorState message={summary.error?.message} onRetry={() => void summary.refetch()} />
      ) : (
        <>
          <CommissionSummaryCard summary={s} title={`Commission · ${REPORT_RANGE_LABELS[range]}`} rangeLabel={REPORT_RANGE_LABELS[range]} />
          <SectionTitle title={`Entries (${s.entries.length})`} icon="cash-outline" />
          {s.entries.length === 0 ? (
            <EmptyState icon="cash-outline" title="No commission yet" message="Commission is generated automatically when an order in your area is delivered." />
          ) : (
            <Card style={{ paddingVertical: 4 }}>
              {s.entries.map((e, i) => (
                <CommissionEntryRow key={e.id} entry={e} />
              ))}
              {s.entries.length === 0 ? null : <View style={{ height: 4 }} />}
            </Card>
          )}
          <SectionTitle title="How commission is calculated" icon="calculator-outline" />
          <Card style={{ paddingVertical: 4 }}>
            {(rules.data ?? [])
              .filter((r) => r.is_active && r.role === profile.role)
              .map((r) => (
                <CommissionRuleRow key={r.id} rule={r} />
              ))}
            <Text style={[typography.small, { paddingVertical: 10 }]}>
              Rule priority: product-specific → category → global. Percentage is applied to the line total; fixed is paid per pack. Entries are created once per delivered item and move pending → approved → received when the admin settles them.
            </Text>
          </Card>
        </>
      )}
    </Screen>
  );
}

/* ─────────────────────────── Attendance ─────────────────────────── */

export function StaffAttendanceScreen() {
  const router = useRouter();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const today = useTodayAttendance(profile.id);
  const list = useAttendanceList({ profileId: profile.id });

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar title="Attendance" subtitle="Mark daily check-in and check-out" profileId={profile.id} onBack={() => router.back()} showCart={false} />
      {today.isLoading ? <SkeletonList count={1} height={120} /> : <AttendancePanel profileId={profile.id} attendance={today.data} />}
      <SectionTitle title="Recent attendance" icon="calendar-outline" />
      {list.isLoading ? (
        <SkeletonList count={4} height={72} />
      ) : list.isError ? (
        <ErrorState message={list.error?.message} onRetry={() => void list.refetch()} />
      ) : (list.data ?? []).length === 0 ? (
        <EmptyState icon="time-outline" title="No attendance records" message="Your daily check-ins will appear here." />
      ) : (
        <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
          {(list.data ?? []).map((a, i) => (
            <ListRow
              key={a.id}
              icon={a.check_out_at ? 'checkmark-done-circle-outline' : 'time-outline'}
              tone={a.check_out_at ? 'green' : 'amber'}
              title={formatDate(a.date)}
              subtitle={`In ${a.check_in_at ? formatDateTime(a.check_in_at).split(', ').pop() : '—'} · Out ${a.check_out_at ? formatDateTime(a.check_out_at).split(', ').pop() : '—'}${a.note ? ` · ${a.note}` : ''}`}
              right={<Badge label={a.check_out_at ? 'Complete' : 'Checked in'} tone={a.check_out_at ? 'success' : 'warning'} size="sm" />}
              last={i === (list.data ?? []).length - 1}
              showChevron={false}
            />
          ))}
        </Card>
      )}
    </Screen>
  );
}

/* ─────────────────────────── Visits ─────────────────────────── */

export function StaffVisitsScreen({ allowGenerate = false, showBack = true }: { allowGenerate?: boolean; showBack?: boolean }) {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const [tab, setTab] = useState<'upcoming' | 'done' | 'reports'>('upcoming');
  // Visit schedules belong to the agronomist who performs them. Channel partners
  // get a read-only view of the visits planned across their assigned villages.
  const isChannelPartner = profile.role === 'channel_partner';
  const villages = useVillages();
  const assignedVillages = useMemo(() => {
    const rows = villages.data ?? [];
    if (profile.role === 'channel_partner') {
      return rows.filter((v) => v.assigned_channel_partner_id === profile.id);
    }
    if (profile.role === 'agronomist') {
      return rows.filter((v) => v.agronomists.some((a) => a.id === profile.id));
    }
    return rows;
  }, [villages.data, profile.id, profile.role]);
  const cpVillageIds = assignedVillages.map((v) => v.id);
  const noVillagesAssigned = !villages.isLoading && assignedVillages.length === 0;
  const scheduleScope = isChannelPartner
    ? { villageIds: cpVillageIds }
    : { profileId: profile.id, role: profile.role };
  const reportScope = isChannelPartner
    ? { villageIds: cpVillageIds }
    : { profileId: profile.id, role: profile.role };
  const visitsEnabled = !isChannelPartner || (!villages.isLoading && cpVillageIds.length > 0);
  const schedules = useVisitSchedules({ ...scheduleScope, limit: 120 }, visitsEnabled);
  const reports = useVisitReports({ ...reportScope, limit: 50 }, visitsEnabled);
  const generate = useApiMutation(() => getApi().visits.generateVisitTimetableByAgronomistId(profile.id, 14), {
    onSuccess: (count) => toast(count > 0 ? `${count} new village visits scheduled (1 village per day)` : 'Timetable is already up to date', 'success'),
  });

  const today = toDateKey();
  const all = schedules.data ?? [];
  const upcoming = all.filter((s) => s.status === 'planned').sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
  const done = all.filter((s) => s.status !== 'planned').sort((a, b) => b.scheduled_date.localeCompare(a.scheduled_date));
  const upcomingShown = tab === 'upcoming' ? upcoming : done;

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar title="Village visits" subtitle="1 village per day timetable & field reports" profileId={profile.id} onBack={showBack ? () => router.back() : undefined} showCart={false} />
      <SegmentedTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'upcoming', label: 'Upcoming', count: upcoming.length },
          { value: 'done', label: 'Completed', count: done.length },
          { value: 'reports', label: 'Reports', count: reports.data?.length ?? 0 },
        ]}
        style={{ marginBottom: 14 }}
      />

      {tab !== 'reports' ? (
        <>
          {allowGenerate && tab === 'upcoming' ? (
            <Button title="Auto-generate next 14 days timetable" icon="calendar-outline" variant="secondary" size="sm" loading={generate.isPending} onPress={() => generate.mutate(undefined)} style={{ marginBottom: 12 }} />
          ) : null}
          {schedules.isLoading ? (
            <SkeletonList count={3} height={110} />
          ) : schedules.isError ? (
            <ErrorState message={schedules.error?.message} onRetry={() => void schedules.refetch()} />
          ) : upcomingShown.length === 0 ? (
            <EmptyState
              icon={noVillagesAssigned ? 'location-outline' : 'navigate-outline'}
              title={noVillagesAssigned ? 'No villages assigned yet' : tab === 'upcoming' ? 'No upcoming visits' : 'No visits completed yet'}
              message={
                noVillagesAssigned
                  ? 'Your account is active. The branch admin will assign villages to you shortly; your visit timetable will appear here once assigned.'
                  : tab === 'upcoming'
                    ? 'Visits are scheduled one village per day across your assigned villages.'
                    : 'Complete a planned visit and submit a report to see it here.'
              }
            />
          ) : (
            upcomingShown.map((s) => {
              const isToday = s.scheduled_date === today && s.status === 'planned';
              return (
                <View key={s.id}>
                  {isToday ? (
                    <View style={styles.todayTag}>
                      <Ionicons name="sunny" size={13} color={colors.primaryDark} />
                      <Text style={{ fontSize: 11.5, fontWeight: '800', color: colors.primaryDark, marginLeft: 4 }}>TODAY'S VILLAGE VISIT</Text>
                    </View>
                  ) : null}
                  <ScheduleCard
                    schedule={s}
                    onComplete={!isChannelPartner && s.status !== 'completed' ? () => router.push(`/VisitDetails?id=${s.id}` as Href) : undefined}
                  />
                </View>
              );
            })
          )}
        </>
      ) : noVillagesAssigned ? (
        <EmptyState
          icon="location-outline"
          title="No villages assigned yet"
          message="Your account is active. The branch admin will assign villages to you shortly; visit reports will appear here once assigned."
        />
      ) : reports.isLoading ? (
        <SkeletonList count={3} height={150} />
      ) : reports.isError ? (
        <ErrorState message={reports.error?.message} onRetry={() => void reports.refetch()} />
      ) : (reports.data ?? []).length === 0 ? (
        <EmptyState icon="document-text-outline" title="No visit reports yet" message="Submit a report after completing a village visit." />
      ) : (
        (reports.data ?? []).map((r) => <VisitReportCard key={r.id} report={r} />)
      )}
    </Screen>
  );
}

export function StaffVisitCompleteScreen() {
  const styles = useThemeStyles(makeStyles);
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const schedules = useVisitSchedules({ profileId: profile.id, role: profile.role, limit: 120 });
  const schedule = (schedules.data ?? []).find((s) => s.id === id);
  const [contacted, setContacted] = useState('0');
  const [registrations, setRegistrations] = useState('0');
  const [orders, setOrders] = useState('0');
  const [discussions, setDiscussions] = useState('');
  const [feedback, setFeedback] = useState('');
  const [issues, setIssues] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  const complete = useApiMutation(
    (report: VisitReportValues) => getApi().visits.completeVisitWithReport({ scheduleId: id, profile, report }),
    {
      onSuccess: () => {
        toast('Visit completed. Report submitted.', 'success');
        router.back();
      },
    },
  );

  const addPhoto = async () => {
    if (photos.length >= 4) {
      toast('Up to 4 photos per visit', 'error');
      return;
    }
    try {
      setUploading(true);
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.6 });
      if (result.canceled || !result.assets?.[0]?.uri) return;
      const url = await getApi().storage.uploadFileToStorage('visit-photos', result.assets[0].uri, profile.id);
      setPhotos((prev) => [...prev, url]);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not attach photo', 'error');
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    const raw = {
      village_id: schedule?.village_id ?? '',
      visit_date: schedule?.scheduled_date ?? toDateKey(),
      farmers_contacted: Number(contacted),
      new_registrations: Number(registrations),
      orders_generated: Number(orders),
      product_discussions: discussions,
      feedback,
      issues,
      photo_urls: photos,
    };
    const parsed = visitReportSchema.safeParse(raw);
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
      await complete.mutateAsync(parsed.data);
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not submit the report');
    } finally {
      setBusy(false);
    }
  };

  if (schedules.isLoading) {
    return (
      <Screen>
        <TopBar title="Complete visit" profileId={profile.id} onBack={() => router.back()} showCart={false} />
        <SkeletonList count={2} height={120} />
      </Screen>
    );
  }

  if (profile.role === 'channel_partner') {
    return (
      <Screen>
        <TopBar title="Complete visit" profileId={profile.id} onBack={() => router.back()} showCart={false} />
        <ErrorState title="Not available" message="Village visits are completed and reported by the assigned agronomist." onRetry={() => router.back()} />
      </Screen>
    );
  }

  if (!schedule) {
    return (
      <Screen>
        <TopBar title="Complete visit" profileId={profile.id} onBack={() => router.back()} showCart={false} />
        <ErrorState title="Visit not found" message="This visit schedule is not assigned to you." onRetry={() => router.back()} />
      </Screen>
    );
  }

  if (schedule.status === 'completed') {
    return (
      <Screen>
        <TopBar title="Complete visit" profileId={profile.id} onBack={() => router.back()} showCart={false} />
        <EmptyState icon="checkmark-done-circle-outline" title="Visit already completed" message="A report has already been submitted for this visit." actionLabel="Go back" onAction={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <TopBar title="Complete visit" subtitle={`${schedule.village?.name ?? 'Village'} · ${formatDate(schedule.scheduled_date)}`} profileId={profile.id} onBack={() => router.back()} showCart={false} />
      {banner ? <Banner tone="danger" title="Could not submit report" message={banner} /> : null}
      <Card tone="primary" style={{ marginBottom: spacing.md }}>
        <Text style={{ fontSize: 15, fontWeight: '800', color: colors.primaryDark }}>{schedule.village?.name} · {schedule.village?.taluka}, {schedule.village?.district}</Text>
        <Text style={[typography.small, { color: colors.primaryDark, marginTop: 3 }]}>Visit date {formatDate(schedule.scheduled_date)}. Submitting this report marks the visit completed and notifies the admin.</Text>
      </Card>
      <Card>
        <TextField label="Farmers contacted" required value={contacted} onChangeText={(t) => setContacted(t.replace(/[^0-9]/g, ''))} keyboardType="number-pad" icon="people-outline" error={errors.farmers_contacted} />
        <TextField label="New farmers registered" required value={registrations} onChangeText={(t) => setRegistrations(t.replace(/[^0-9]/g, ''))} keyboardType="number-pad" icon="person-add-outline" error={errors.new_registrations} />
        <TextField label="Orders generated" required value={orders} onChangeText={(t) => setOrders(t.replace(/[^0-9]/g, ''))} keyboardType="number-pad" icon="cart-outline" error={errors.orders_generated} />
        <TextArea label="Products discussed" required value={discussions} onChangeText={setDiscussions} placeholder="e.g. Neem oil for whitefly, DAP dosage for wheat" error={errors.product_discussions} />
        <TextArea label="Farmer feedback" value={feedback} onChangeText={setFeedback} placeholder="What did farmers say?" error={errors.feedback} />
        <TextArea label="Issues or problems noticed" value={issues} onChangeText={setIssues} placeholder="Pest outbreaks, damaged stock, etc." error={errors.issues} />
      </Card>
      <SectionTitle title={`Photos (${photos.length}/4)`} icon="camera-outline" />
      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {photos.map((uri, i) => (
            <View key={`${uri}-${i}`} style={{ width: 78 }}>
              <RemoteImage uri={uri} height={78} radius={10} style={{ width: 78 }} />
              <Pressable onPress={() => setPhotos((p) => p.filter((_, idx) => idx !== i))} style={styles.photoRemove} hitSlop={6}>
                <Ionicons name="close" size={13} color={colors.white} />
              </Pressable>
            </View>
          ))}
          {photos.length < 4 ? (
            <Pressable onPress={() => void addPhoto()} style={styles.photoAdd} disabled={uploading}>
              <Ionicons name={uploading ? 'hourglass-outline' : 'camera-outline'} size={22} color={colors.primary} />
              <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary, marginTop: 3 }}>{uploading ? 'Uploading…' : 'Add photo'}</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={[typography.small, { marginTop: 8 }]}>Optional. Attach up to 4 field photos from this visit.</Text>
      </Card>
      <Button title="Submit report & complete visit" icon="checkmark-done-outline" onPress={() => void submit()} loading={busy} style={{ marginTop: 16 }} />
    </Screen>
  );
}

/* ─────────────────────────── Queries inbox (staff) ─────────────────────────── */

export function StaffQueriesScreen({ canResolve = true, showBack = true }: { canResolve?: boolean; showBack?: boolean }) {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const queries = useQueriesList(profile);
  const [tab, setTab] = useState<'open' | 'in_progress' | 'resolved'>('open');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const startMutation = useApiMutation((queryId: string) => getApi().queries.markQueryInProgressById(queryId, profile), {
    onSuccess: () => toast('Query marked as in progress. The farmer has been notified.', 'success'),
  });
  const resolveMutation = useApiMutation((vars: { queryId: string; note: string }) => getApi().queries.resolveQueryById(vars.queryId, vars.note, profile), {
    onSuccess: () => {
      toast('Query resolved. The farmer has been notified.', 'success');
      setSelectedId(null);
      setNote('');
    },
  });

  const list = queries.data ?? [];
  const selected = list.find((q) => q.id === selectedId) ?? null;
  const filtered = list.filter((q) => q.status === tab);
  const counts = {
    open: list.filter((q) => q.status === 'open').length,
    in_progress: list.filter((q) => q.status === 'in_progress').length,
    resolved: list.filter((q) => q.status === 'resolved').length,
  };

  const doResolve = async () => {
    if (!selected) return;
    if (note.trim().length < 5) {
      setError('Please add a resolution note (at least 5 characters)');
      return;
    }
    setError(null);
    try {
      await resolveMutation.mutateAsync({ queryId: selected.id, note: note.trim() });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not resolve the query');
    }
  };

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar title="Farmer queries" subtitle="Questions from farmers in your villages" profileId={profile.id} onBack={showBack ? () => router.back() : undefined} showCart={false} />
      <SegmentedTabs
        value={tab}
        onChange={(t) => { setTab(t); setSelectedId(null); }}
        tabs={[
          { value: 'open', label: 'Open', count: counts.open },
          { value: 'in_progress', label: 'In progress', count: counts.in_progress },
          { value: 'resolved', label: 'Resolved', count: counts.resolved },
        ]}
        style={{ marginBottom: 14 }}
      />

      {selected ? (
        <Card tone="primary" style={{ marginBottom: spacing.md }}>
          <View style={styles.rowBetween}>
            <Text style={[typography.h3, { flex: 1, color: colors.primaryDark }]}>{selected.subject}</Text>
            <Pressable onPress={() => { setSelectedId(null); setNote(''); setError(null); }} hitSlop={8}>
              <Text style={{ color: colors.primaryDark, fontWeight: '700' }}>Close</Text>
            </Pressable>
          </View>
          <Text style={[typography.small, { color: colors.primaryDark, marginTop: 2 }]}>
            {selected.farmer_name} · {selected.village_name ?? '—'} · {selected.farmer_phone}
          </Text>
          <Text style={[typography.body, { marginTop: 6, color: colors.text }]}>{selected.description}</Text>
          {canResolve && selected.status !== 'resolved' ? (
            <View style={{ marginTop: 12 }}>
              {selected.status === 'open' ? (
                <Button title="Start working on this query" icon="play-circle-outline" variant="secondary" size="sm" loading={startMutation.isPending} onPress={() => startMutation.mutate(selected.id)} style={{ marginBottom: 10 }} />
              ) : null}
              <TextArea label="Resolution note (sent to the farmer)" required value={note} onChangeText={setNote} placeholder="Diagnosis and recommended product / dose…" error={error ?? undefined} containerStyle={{ marginBottom: 8 }} />
              <Button title="Mark as resolved" icon="checkmark-done-outline" size="sm" loading={resolveMutation.isPending} onPress={() => void doResolve()} />
            </View>
          ) : selected.resolution_note ? (
            <View style={[styles.resolutionBox, { marginTop: 10 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="checkmark-circle" size={15} color={colors.primary} />
                <Text style={[typography.bodyStrong, { color: colors.primaryDark }]}>
                  Resolved by {selected.resolved_by_name ?? 'Support team'}
                </Text>
              </View>
              {selected.resolved_by_role ? (
                <View style={{ alignSelf: 'flex-start', marginTop: 5, backgroundColor: colors.card, borderRadius: radius.full, borderWidth: 1, borderColor: colors.primaryMid, paddingHorizontal: 8, paddingVertical: 2 }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '800', color: colors.primaryDark }}>{ROLE_LABELS[selected.resolved_by_role]}</Text>
                </View>
              ) : null}
              <Text style={[typography.small, { color: colors.textSoft, marginTop: 6 }]}>{selected.resolution_note}</Text>
            </View>
          ) : null}
        </Card>
      ) : null}

      {queries.isLoading ? (
        <SkeletonList count={4} height={110} />
      ) : queries.isError ? (
        <ErrorState message={queries.error?.message} onRetry={() => void queries.refetch()} />
      ) : filtered.length === 0 ? (
        <EmptyState icon="help-buoy-outline" title={`No ${tab.replace('_', ' ')} queries`} message="New questions from farmers in your villages will appear here." />
      ) : (
        filtered.map((q) => <QueryCard key={q.id} query={q} showFarmer onPress={() => { setSelectedId(q.id); setNote(''); setError(null); }} />)
      )}
    </Screen>
  );
}

/* ─────────────────────────── Consultations (staff) ─────────────────────────── */

export function StaffConsultationsScreen({ canManage = false }: { canManage?: boolean }) {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const consultations = useConsultationsList(profile);

  const update = useApiMutation(
    (vars: { id: string; status: ConsultationRow['status'] }) =>
      getApi().consultations.updateConsultationById(
        vars.id,
        { status: vars.status, ...(canManage ? { assignedAgronomistId: profile.id } : {}) },
        profile,
      ),
    { onSuccess: (_d, vars) => toast(`Consultation marked as ${CONSULTATION_STATUS_LABELS[vars.status].toLowerCase()}`, 'success') },
  );

  const list = consultations.data ?? [];

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar title="Consultations" subtitle={canManage ? 'Accept, complete or cancel farmer requests' : 'Consultation requests from your farmers'} profileId={profile.id} onBack={() => router.back()} showCart={false} />
      {consultations.isLoading ? (
        <SkeletonList count={3} height={130} />
      ) : consultations.isError ? (
        <ErrorState message={consultations.error?.message} onRetry={() => void consultations.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState icon="chatbubbles-outline" title="No consultation requests" message="Farmers can request a call or field visit from their app." />
      ) : (
        list.map((c) => {
          const open = c.status === 'requested' || c.status === 'scheduled';
          return (
            <Card key={c.id} style={{ marginBottom: spacing.md }}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={typography.h3}>{CONSULTATION_TYPE_LABELS[c.type]} · {c.farmer_name}</Text>
                  <Text style={[typography.small, { marginTop: 2 }]}>{c.village_name ?? '—'} · +91 {c.farmer_phone}</Text>
                </View>
                <Badge label={CONSULTATION_STATUS_LABELS[c.status]} tone={CONSULTATION_STATUS_TONES[c.status]} size="sm" />
              </View>
              <Text style={[typography.small, { marginTop: 6 }]}>
                Preferred date: {formatDate(c.preferred_date)} · requested {formatDate(c.created_at, false)}
                {c.assigned_agronomist_name ? ` · with ${c.assigned_agronomist_name}` : ''}
              </Text>
              {c.notes ? <Text style={[typography.body, { marginTop: 6, color: colors.textSoft }]}>{c.notes}</Text> : null}
              {canManage && open ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                  {c.status === 'requested' ? (
                    <Button title="Accept & schedule" icon="calendar-outline" size="sm" loading={update.isPending} onPress={() => update.mutate({ id: c.id, status: 'scheduled' })} style={{ flexGrow: 1, minWidth: 140 }} />
                  ) : null}
                  <Button title="Mark completed" icon="checkmark-done-outline" variant="secondary" size="sm" loading={update.isPending} onPress={() => update.mutate({ id: c.id, status: 'completed' })} style={{ flexGrow: 1, minWidth: 140 }} />
                  <Button title="Cancel" variant="dangerOutline" size="sm" loading={update.isPending} onPress={() => update.mutate({ id: c.id, status: 'cancelled' })} />
                </View>
              ) : null}
            </Card>
          );
        })
      )}
    </Screen>
  );
}

/* ─────────────────────────── Notifications & profile ─────────────────────────── */

export function StaffProfileScreen({ children }: { children?: React.ReactNode }) {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const signOut = useAuthStore((s) => s.signOut);

  const doSignOut = async () => {
    await signOut().catch(() => undefined);
    toast('Signed out', 'info');
    router.replace('/Login' as Href);
  };

  const confirm = () => {
    if (Platform.OS === 'web') {
      void doSignOut();
      return;
    }
    Alert.alert('Sign out?', 'You will need to sign in again to continue.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void doSignOut() },
    ]);
  };

  return (
    <Screen>
      <TopBar title="Profile" subtitle={ROLE_LABELS[profile.role]} profileId={profile.id} onBack={() => router.back()} showCart={false} />
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13 }}>
          <Avatar name={profile.full_name} uri={profile.avatar_url} size={62} />
          <View style={{ flex: 1 }}>
            <Text style={typography.h2}>{profile.full_name}</Text>
            <Text style={typography.small}>+91 {profile.phone}{profile.email ? ` · ${profile.email}` : ''}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
              <Badge label={ROLE_LABELS[profile.role]} tone="green" size="sm" icon={profile.role === 'agronomist' ? 'medkit' : 'people'} />
              <Badge label={profile.is_active ? 'Active' : 'Inactive'} tone={profile.is_active ? 'success' : 'danger'} size="sm" />
            </View>
          </View>
        </View>
      </Card>
      {children}
      <AppearanceSection />
      <Card tone="flat" style={{ marginTop: spacing.lg }}>
        <Text style={typography.small}>
          <Text style={{ fontWeight: '800' }}>Season: </Text>
          {currentSeasonLabel()}
        </Text>
      </Card>
      <SignOutButton onPress={confirm} />
    </Screen>
  );
}

/* ─────────────────────────── Styles ─────────────────────────── */

const makeStyles = defineStyles((c) => ({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  heroImage: { borderRadius: radius.lg },
  thumbWrap: { borderRadius: radius.sm + 2, borderWidth: 1, borderColor: c.border, padding: 2, backgroundColor: c.card },
  thumbWrapActive: { borderWidth: 2, borderColor: c.primary },
  galleryArrow: { position: 'absolute', top: 92, width: 36, height: 36, borderRadius: 18, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center', shadowColor: c.shadow, shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  galleryCounter: { position: 'absolute', right: 10, bottom: 10, backgroundColor: c.packTagBg, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.full },
  galleryCounterText: { color: c.white, fontSize: 11, fontWeight: '800' },
  variantRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.card, borderRadius: radius.md, borderWidth: 1.5, borderColor: c.border, padding: 12 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: c.borderStrong, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.primary },
  actionError: { color: c.danger, fontSize: 12.5, fontWeight: '700', marginTop: 8 },
  captureRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: spacing.sm, marginBottom: spacing.sm },
  callBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: c.primaryLight, alignItems: 'center', justifyContent: 'center' },
  todayTag: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', backgroundColor: c.accentLight, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.full, marginBottom: 6 },
  photoAdd: { width: 78, height: 78, borderRadius: 10, borderWidth: 1.5, borderColor: c.primaryMid, borderStyle: 'dashed', backgroundColor: c.primaryLight, alignItems: 'center', justifyContent: 'center' },
  photoRemove: { position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: c.danger, alignItems: 'center', justifyContent: 'center' },
  resolutionBox: { backgroundColor: c.card, borderRadius: radius.sm, padding: 10 },
}));
