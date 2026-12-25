import type { ColorTokens } from '@agriconnect/shared';
import React, { useMemo, useState } from 'react';
import {ScrollView, Text, View} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import {
  Chip,
  EmptyState,
  ErrorState,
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

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'flex-start', paddingTop: 12, paddingBottom: 14, paddingRight: 6, gap: 8 }}>
        <Chip label="All categories" selected={!categoryId} onPress={() => setCategoryId('')} />
        {(categories.data ?? []).map((c) => (
          <Chip key={c.id} label={c.name} selected={categoryId === c.id} onPress={() => setCategoryId(categoryId === c.id ? '' : c.id)} />
        ))}
      </ScrollView>

      <View style={[styles.rowBetween, { marginBottom: spacing.md }]}>
        <Text style={[typography.small, { fontWeight: '700', color: colors.textSoft }]}>
          {products.isLoading ? 'Loading products…' : `${count} product${count === 1 ? '' : 's'} found`}
        </Text>
        <Chip label="In stock only" icon={inStockOnly ? 'checkmark-circle' : 'ellipse-outline'} selected={inStockOnly} onPress={() => setInStockOnly((v) => !v)} />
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
          {(products.data ?? []).map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              onPress={() => router.push(`/ProductDetails?id=${p.id}` as Href)}
              onAdd={() => {
                const variant = [...p.variants].filter((v) => v.in_stock).sort((a, b) => a.price - b.price)[0];
                if (!variant) {
                  toast('This product is out of stock', 'error');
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
                });
                toast(`${p.name} (${variant.pack_size}) added to cart`, 'success');
              }}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}

const makeStyles = defineStyles((c) => ({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
}));
