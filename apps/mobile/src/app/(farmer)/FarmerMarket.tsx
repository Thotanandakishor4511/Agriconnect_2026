import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import {
  Chip,
  EmptyState,
  ErrorState,
  FilterChipRow,
  ProductCard,
  Screen,
  SearchBar,
  SkeletonList,
  TopBar,
  colors,
  spacing,
  typography,
  useCartStore,
  useCategories,
  useDebounced,
  useProducts,
  useProfile,
  useRefresh,
  useToast,
  useThemeStyles,
  defineStyles
} from '@/ui';

export default function FarmerMarketScreen() {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const cartItems = useCartStore((s) => s.items);
  const { refreshing, onRefresh } = useRefresh();
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const debounced = useDebounced(search, 300);

  const categories = useCategories();
  const products = useProducts({ search: debounced, categoryId: categoryId || undefined, inStockOnly });

  const count = useMemo(() => products.data?.length ?? 0, [products.data]);

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar title="Marketplace" subtitle="Genuine inputs delivered to your village · Cash on Delivery" profileId={profile.id} />
      <SearchBar value={search} onChange={setSearch} placeholder="Search urea, neem oil, bollworm…" />

      <FilterChipRow>
        <Chip label="All categories" selected={!categoryId} onPress={() => setCategoryId('')} />
        {(categories.data ?? []).map((c) => (
          <Chip key={c.id} label={c.name} selected={categoryId === c.id} onPress={() => setCategoryId(categoryId === c.id ? '' : c.id)} />
        ))}
      </FilterChipRow>

      <View style={[styles.rowBetween, { marginBottom: spacing.md }]}>
        <Text style={[typography.small, { fontWeight: '700', color: colors.textSoft }]}>
          {products.isLoading ? 'Loading products…' : `${count} product${count === 1 ? '' : 's'} found`}
        </Text>
        <Chip label="In Stock" icon={inStockOnly ? 'checkmark-circle' : 'ellipse-outline'} selected={inStockOnly} onPress={() => setInStockOnly((v) => !v)} />
      </View>

      {products.isLoading ? (
        <SkeletonList count={4} height={210} />
      ) : products.isError ? (
        <ErrorState message={products.error?.message} onRetry={() => void products.refetch()} />
      ) : count === 0 ? (
        <EmptyState
          icon="storefront-outline"
          title="No products match your search"
          message="Try a different crop problem, category or clear the filters."
          actionLabel="Clear filters"
          onAction={() => {
            setSearch('');
            setCategoryId('');
            setInStockOnly(false);
          }}
        />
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
                  if (cartQty >= variant.available_qty) {
                    toast(`Only ${variant.available_qty} available for ${variant.pack_size}`, 'error');
                    return;
                  }
                  useCartStore.getState().addItem({
                    variantId: variant.id,
                    productId: p.id,
                    productName: p.name,
                    packSize: variant.pack_size,
                    price: variant.price,
                    imageUrl: p.images[0] ?? null,
                    maxQty: variant.available_qty,
                    qty: 1,
                  });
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

const makeStyles = defineStyles((c) => ({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
}));
