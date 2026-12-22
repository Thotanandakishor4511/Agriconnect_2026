'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Plus } from 'lucide-react';
import type { ProductListItem } from '@agriconnect/shared';
import { Button, Card, PageHeader, Tabs } from '@/components/ui';
import { ProductFormDialog } from './components/ProductFormDialog';
import { ProductsFilters, type ProductFilterValues } from './components/ProductsFilters';
import { ProductsStats } from './components/ProductsStats';
import { ProductsTable } from './components/ProductsTable';
import { TaxonomySection } from './components/TaxonomySection';
import { VariantsDialog } from './components/VariantsDialog';
import {
  useAdminBrands,
  useAdminCategories,
  useAdminProducts,
  useSetProductActive,
} from './hooks/useAdminProducts';

const INITIAL_FILTERS: ProductFilterValues = { category: '', brand: '' };

/** Products screen: stats, products/taxonomy tabs, table, product form and pack dialogs. */
export function ProductsPage() {
  const [tab, setTab] = useState<'products' | 'taxonomy'>('products');
  const [filters, setFilters] = useState<ProductFilterValues>(INITIAL_FILTERS);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProductListItem | null>(null);
  const [packsForId, setPacksForId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const products = useAdminProducts();
  const categories = useAdminCategories();
  const brands = useAdminBrands();
  const setProductActive = useSetProductActive();
  const setProductActiveAsync = setProductActive.mutateAsync;

  const all = products.data ?? [];
  const cats = categories.data ?? [];
  const brs = brands.data ?? [];
  const packsFor = packsForId ? all.find((p) => p.id === packsForId) ?? null : null;

  const filtered = useMemo(
    () =>
      all
        .filter((p) => (filters.category ? p.category_id === filters.category : true))
        .filter((p) => (filters.brand ? p.brand_id === filters.brand : true)),
    [all, filters],
  );

  /** Publishes or pauses a product directly from the table row. */
  const toggleActive = useCallback(
    async (p: ProductListItem) => {
      setBusyId(p.id);
      try {
        await setProductActiveAsync({ productId: p.id, isActive: !p.is_active });
        toast.success(p.is_active ? `${p.name} paused — hidden from the marketplace` : `${p.name} is live on the marketplace`);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Could not update the product');
      } finally {
        setBusyId(null);
      }
    },
    [setProductActiveAsync],
  );

  /** Wraps the row toggle handler so table columns stay referentially stable. */
  const handleToggleActive = useCallback((p: ProductListItem) => void toggleActive(p), [toggleActive]);

  return (
    <div>
      <PageHeader
        title="Products"
        description="Manage the agri-input catalogue: categories, brands, products, pack sizes with prices, opening stock, images and crop/pest/disease tags."
        actions={
          <Button onClick={() => setFormOpen(true)}>
            <Plus className="size-4" /> Add product
          </Button>
        }
      />

      <ProductsStats products={all} />

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'products', label: 'Products', count: all.length },
          { value: 'taxonomy', label: 'Categories & brands', count: cats.length + brs.length },
        ]}
        className="mb-4"
      />

      {tab === 'products' ? (
        <Card>
          <ProductsFilters value={filters} categories={cats} brands={brs} onChange={setFilters} />
          <ProductsTable
            products={filtered}
            loading={products.isLoading}
            error={products.isError ? (products.error instanceof Error ? products.error.message : 'Could not load products') : null}
            busyId={busyId}
            onRetry={() => void products.refetch()}
            onEdit={setEditing}
            onOpenPacks={setPacksForId}
            onToggleActive={handleToggleActive}
          />
        </Card>
      ) : (
        <TaxonomySection categories={cats} brands={brs} products={all} />
      )}

      <ProductFormDialog
        key={editing ? `edit-${editing.id}` : formOpen ? 'create-open' : 'create-closed'}
        open={formOpen || !!editing}
        product={editing ?? undefined}
        categories={cats}
        brands={brs}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSaved={() => {
          setFormOpen(false);
          setEditing(null);
        }}
      />

      <VariantsDialog key={packsForId ? `packs-${packsForId}` : 'packs-closed'} product={packsFor} onClose={() => setPacksForId(null)} />
    </div>
  );
}
