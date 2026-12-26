import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {Pressable, ScrollView, Text, View} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  DISCOUNT_THRESHOLD,
  formatCurrency,
  type VariantWithStock,
  type ColorTokens
} from '@agriconnect/shared';
import {
  Badge,
  BottomBar,
  Button,
  Card,
  ErrorState,
  KeyValue,
  RemoteImage,
  Screen,
  SectionTitle,
  Skeleton,
  Stepper,
  StockBadge,
  TopBar,
  colors,
  radius,
  spacing,
  typography,
  addVariantToCart,
  useCartStore,
  useProduct,
  StaffProductScreen,
  useProfile,
  useToast,
  useThemeStyles,
  defineStyles
} from '@/ui';

function FarmerProductDetailsScreen() {
  const styles = useThemeStyles(makeStyles);
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const product = useProduct(id || undefined);
  const p = product.data;
  const cartItems = useCartStore((s) => s.items);

  const [variantId, setVariantId] = useState<string>('');
  const [imageIndex, setImageIndex] = useState(0);

  const selected: VariantWithStock | undefined = useMemo(() => {
    if (!p) return undefined;
    return p.variants.find((v) => v.id === variantId) ?? p.variants.find((v) => v.in_stock) ?? p.variants[0];
  }, [p, variantId]);

  useEffect(() => {
    setImageIndex(0);
  }, [id]);

  // Refresh live stock whenever the product screen is opened or revisited.
  useFocusEffect(useCallback(() => { void product.refetch(); }, [product.refetch]));

  if (product.isLoading) {
    return (
      <Screen>
        <TopBar title="Product" profileId={profile.id} onBack={() => router.back()} />
        <Skeleton height={240} radius={16} />
        <Skeleton width="70%" height={22} style={{ marginTop: 16 }} />
        <Skeleton width="40%" height={16} style={{ marginTop: 10 }} />
        <Skeleton height={90} style={{ marginTop: 16 }} />
      </Screen>
    );
  }

  if (product.isError || !p) {
    return (
      <Screen>
        <TopBar title="Product" profileId={profile.id} onBack={() => router.back()} />
        <ErrorState title="Product not found" message={product.error?.message ?? 'This product may have been removed.'} onRetry={() => void product.refetch()} />
      </Screen>
    );
  }

  const inStock = !!selected && selected.in_stock;
  const safeImageIndex = Math.min(imageIndex, Math.max(0, p.images.length - 1));
  const maxQty = selected?.available_qty ?? 0;
  const cartQty = cartItems.find((i) => i.variantId === selected?.id)?.qty ?? 0;
  const remaining = Math.max(0, maxQty - cartQty);
  const canAdd = inStock && remaining > 0;

  // Single state = cart store. + / − and Add to cart stay on the cart;
  // Buy now uses a transient express item and never changes the cart.
  const handleAdd = () => {
    if (!selected) return;
    if (cartQty > 0) {
      router.push('/Cart' as Href);
      return;
    }
    if (!inStock) {
      toast('This pack is out of stock', 'error');
      return;
    }
    const result = addVariantToCart(selected, p, 1);
    toast(result.message, result.ok ? 'success' : 'error');
  };

  const buyNow = () => {
    if (!selected) return;
    if (!inStock) {
      toast('This pack is out of stock', 'error');
      return;
    }
    const liveQty = useCartStore.getState().items.find((i) => i.variantId === selected.id)?.qty ?? 0;
    if (selected.available_qty - liveQty < 1) {
      toast(`Maximum available quantity (${selected.available_qty}) is already in your cart`, 'error');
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
              title={cartQty > 0 ? 'Go to cart' : remaining === 0 && inStock ? 'Max in cart' : 'Add to cart'}
              icon={cartQty > 0 ? 'cart-outline' : 'add-circle-outline'}
              variant="secondary"
              onPress={handleAdd}
              disabled={!inStock || (cartQty === 0 && remaining === 0)}
              style={{ flex: 1 }}
            />
            <Button title={remaining === 0 && inStock ? 'Max in cart' : 'Buy now'} icon="flash-outline" onPress={buyNow} disabled={!canAdd} style={{ flex: 1 }} />
          </View>
        </BottomBar>
      }
    >
      <TopBar title={p.name} subtitle={p.brand?.name ?? p.category?.name ?? undefined} onBack={() => router.back()} profileId={profile.id} />

      <View style={styles.heroImage}>
        <RemoteImage uri={p.images[safeImageIndex] ?? p.images[0]} height={242} radius={radius.lg} />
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
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', flex: 1 }}>
            {p.category ? <Badge label={p.category.name} tone="green" size="sm" /> : null}
            {p.brand ? <Badge label={p.brand.name} tone="neutral" size="sm" /> : null}
          </View>
          {selected ? <StockBadge status={selected.stock_status} size="sm" /> : null}
        </View>
        <Text style={[typography.h2, { marginTop: 8 }]}>{p.name}</Text>
        <Text style={[typography.small, { marginTop: 4 }]}>{p.description}</Text>
      </Card>

      <SectionTitle title="Choose pack size" icon="cube-outline" />
      {p.variants.length === 0 ? (
        <Card tone="flat">
          <Text style={typography.small}>No packs are configured for this product yet.</Text>
        </Card>
      ) : (
        <View style={{ gap: 8 }}>
          {p.variants.map((v) => {
            const active = selected?.id === v.id;
            return (
              <Pressable
                key={v.id}
                onPress={() => setVariantId(v.id)}
                style={[styles.variantRow, active && styles.variantRowActive, !v.in_stock && { opacity: 0.7 }]}
              >
                <View style={[styles.radio, active && { borderColor: colors.primary }]}>{active ? <View style={styles.radioDot} /> : null}</View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{v.pack_size}</Text>
                  <Text style={typography.small}>
                    {v.in_stock ? `${v.available_qty} pack${v.available_qty === 1 ? '' : 's'} available` : 'Out of stock'}
                    {v.in_stock && v.stock_status === 'low_stock' ? ' · low stock' : ''}
                  </Text>
                </View>
                <Text style={{ fontSize: 16, fontWeight: '800', color: colors.primaryDark }}>{formatCurrency(v.price)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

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
          <Text style={[typography.small, { marginTop: 8 }]}>
            <Ionicons name="pricetag-outline" size={12} color={colors.primary} /> Get 5% off when your cart subtotal crosses {formatCurrency(DISCOUNT_THRESHOLD)}.
          </Text>
        </Card>
      ) : null}
      {!inStock && selected ? (
        <Card tone="warning" style={{ marginTop: spacing.md }}>
          <Text style={[typography.body, { color: colors.warning, fontWeight: '700' }]}>Out of stock — cannot add more than available quantity.</Text>
        </Card>
      ) : null}

      <SectionTitle title="Product details" icon="information-circle-outline" />
      <Card style={{ gap: 10 }}>
        {p.composition ? <KeyValue label="Composition" value={p.composition} /> : null}
        {p.specifications ? <KeyValue label="Specifications" value={p.specifications} /> : null}
        {p.recommended_dosage ? <KeyValue label="Recommended dosage" value={p.recommended_dosage} /> : null}
        {p.usage_instructions ? (
          <View>
            <Text style={styles.label}>How to use</Text>
            <Text style={[typography.body, { color: colors.textSoft, marginTop: 3 }]}>{p.usage_instructions}</Text>
          </View>
        ) : null}
      </Card>

      {p.crops.length + p.pests.length + p.diseases.length > 0 ? (
        <>
          <SectionTitle title="Suitable for" icon="leaf-outline" />
          <Card>
            {p.crops.length ? <TagLine label="Crops" values={p.crops} /> : null}
            {p.pests.length ? <TagLine label="Pests" values={p.pests} /> : null}
            {p.diseases.length ? <TagLine label="Diseases / deficiencies" values={p.diseases} /> : null}
          </Card>
        </>
      ) : null}

      <View style={styles.codNote}>
        <Ionicons name="cash-outline" size={18} color={colors.primary} />
        <Text style={[typography.small, { flex: 1, color: colors.textSoft }]}>
          Cash on Delivery only. Pay in cash when your Channel Partner delivers to your farm. Stock is reserved as soon as you place the order.
        </Text>
      </View>
    </Screen>
  );
}

export default function ProductDetailsScreen() {
  const profile = useProfile();
  if (profile.role === 'farmer') return <FarmerProductDetailsScreen />;
  return <StaffProductScreen />;
}

function TagLine({ label, values }: { label: string; values: string[] }) {
  const styles = useThemeStyles(makeStyles);
  return (
    <View style={{ marginBottom: 8 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 5 }}>
        {values.map((v) => (
          <Badge key={v} label={v} tone="green" size="sm" />
        ))}
      </View>
    </View>
  );
}

const makeStyles = defineStyles((c) => ({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroImage: { borderRadius: radius.lg, shadowColor: c.shadow, shadowOpacity: 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 4 },
  thumbWrap: { borderRadius: radius.sm + 2, borderWidth: 1, borderColor: c.border, padding: 2, backgroundColor: c.card },
  thumbWrapActive: { borderWidth: 2, borderColor: c.primary },
  galleryArrow: { position: 'absolute', top: 103, width: 36, height: 36, borderRadius: 18, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center', shadowColor: c.shadow, shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  galleryCounter: { position: 'absolute', right: 10, bottom: 10, backgroundColor: c.packTagBg, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.full },
  galleryCounterText: { color: c.white, fontSize: 11, fontWeight: '800' },
  variantRow: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: c.card, borderRadius: radius.md, borderWidth: 1.5, borderColor: c.border, padding: 13, minHeight: 64 },
  variantRowActive: { borderColor: c.primary, backgroundColor: c.primaryLight, shadowColor: c.shadow, shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  radio: { width: 21, height: 21, borderRadius: 11, borderWidth: 2, borderColor: c.borderStrong, alignItems: 'center', justifyContent: 'center', backgroundColor: c.card },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.primary },
  label: { ...typography.label, fontSize: 10.5 },
  codNote: { flexDirection: 'row', gap: 10, backgroundColor: c.primaryLight, borderRadius: radius.md, padding: 13, marginTop: spacing.lg, alignItems: 'flex-start', borderWidth: 1, borderColor: c.primaryMid },
}));
