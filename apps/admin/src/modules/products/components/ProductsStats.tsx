'use client';

import React, { useMemo } from 'react';
import type { ProductListItem } from '@agriconnect/shared';
import { StatCard } from '@/components/ui';

/** Summary cards above the products table (live count, packs, stock and restock need). */
export function ProductsStats({ products }: { products: ProductListItem[] }) {
  const stats = useMemo(() => {
    const live = products.filter((p) => p.is_active).length;
    const totalStock = products.reduce((s, p) => s + p.variants.reduce((x, v) => x + v.available_qty, 0), 0);
    const lowOrOut = products.filter((p) => p.variants.some((v) => v.stock_status !== 'in_stock')).length;
    const packs = products.reduce((s, p) => s + p.variants.length, 0);
    return { live, totalStock, lowOrOut, packs };
  }, [products]);

  return (
    <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Products" value={products.length} hint={`${stats.live} live on marketplace`} tone="green" />
      <StatCard label="Pack sizes (variants)" value={stats.packs} hint="Each pack has its own price & stock" tone="blue" />
      <StatCard label="Available packs" value={stats.totalStock} hint="Sum of available stock" tone="purple" />
      <StatCard label="Products needing restock" value={stats.lowOrOut} hint="At least one pack low or out of stock" tone={stats.lowOrOut ? 'amber' : 'green'} />
    </div>
  );
}
