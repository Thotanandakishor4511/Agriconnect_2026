'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { Brand, Category, ProductListItem } from '@agriconnect/shared';
import { Button, Card, Dialog } from '@/components/ui';
import { BrandDialog } from './BrandDialog';
import { CategoryDialog } from './CategoryDialog';
import { useDeleteBrand } from '../hooks/useAdminProducts';

/** Categories & brands tab: two tables plus add/edit dialogs and brand delete confirm. */
export function TaxonomySection({
  categories,
  brands,
  products,
}: {
  categories: Category[];
  brands: Brand[];
  products: ProductListItem[];
}) {
  const deleteBrand = useDeleteBrand();
  const [catDialog, setCatDialog] = useState<{ open: boolean; category?: Category }>({ open: false });
  const [brandDialog, setBrandDialog] = useState<{ open: boolean; brand?: Brand }>({ open: false });
  const [deletingBrand, setDeletingBrand] = useState<Brand | null>(null);
  const [busy, setBusy] = useState(false);

  /** Counts products currently assigned to a category. */
  const productCount = (catId: string) => products.filter((p) => p.category_id === catId).length;

  /** Counts products currently assigned to a brand. */
  const brandCount = (brandId: string) => products.filter((p) => p.brand_id === brandId).length;

  /** Deletes the brand selected in the confirmation dialog (blocked if in use). */
  const removeBrand = async () => {
    if (!deletingBrand) return;
    setBusy(true);
    try {
      await deleteBrand.mutateAsync(deletingBrand.id);
      toast.success(`Brand "${deletingBrand.name}" deleted`);
      setDeletingBrand(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete the brand');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div>
            <div className="text-sm font-bold text-ink">Categories ({categories.length})</div>
            <div className="text-[11px] text-ink-muted">Used by the marketplace filter, tags and commission rules.</div>
          </div>
          <Button size="sm" onClick={() => setCatDialog({ open: true })}>
            <Plus className="size-3.5" /> Add category
          </Button>
        </div>
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                {['Category', 'Parent', 'Products', ''].map((h) => (
                  <th key={h} className="whitespace-nowrap border-b border-line bg-cream/70 px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-ink-muted">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => (
                <tr key={c.id}>
                  <td className="border-b border-line/70 px-4 py-2.5 font-bold text-ink">{c.name}</td>
                  <td className="border-b border-line/70 px-4 py-2.5 text-xs text-ink-muted">{categories.find((x) => x.id === c.parent_id)?.name ?? '—'}</td>
                  <td className="border-b border-line/70 px-4 py-2.5 tabular-nums">{productCount(c.id)}</td>
                  <td className="border-b border-line/70 px-4 py-2.5 text-right">
                    <Button variant="outline" size="sm" onClick={() => setCatDialog({ open: true, category: c })}>
                      <Pencil className="size-3.5" /> Edit
                    </Button>
                  </td>
                </tr>
              ))}
              {categories.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-ink-muted">No categories yet.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div>
            <div className="text-sm font-bold text-ink">Brands ({brands.length})</div>
            <div className="text-[11px] text-ink-muted">A brand used by any product cannot be deleted.</div>
          </div>
          <Button size="sm" onClick={() => setBrandDialog({ open: true })}>
            <Plus className="size-3.5" /> Add brand
          </Button>
        </div>
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                {['Brand', 'Products', ''].map((h) => (
                  <th key={h} className="whitespace-nowrap border-b border-line bg-cream/70 px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-ink-muted">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {brands.map((b) => (
                <tr key={b.id}>
                  <td className="border-b border-line/70 px-4 py-2.5 font-bold text-ink">
                    {b.name}
                    {b.logo_url ? <span className="ml-2 text-[10.5px] font-semibold text-ink-muted">logo set</span> : null}
                  </td>
                  <td className="border-b border-line/70 px-4 py-2.5 tabular-nums">{brandCount(b.id)}</td>
                  <td className="border-b border-line/70 px-4 py-2.5">
                    <div className="flex justify-end gap-1.5">
                      <Button variant="outline" size="sm" onClick={() => setBrandDialog({ open: true, brand: b })}>
                        <Pencil className="size-3.5" /> Edit
                      </Button>
                      <Button variant="dangerOutline" size="sm" onClick={() => setDeletingBrand(b)}>
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {brands.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-xs text-ink-muted">No brands yet.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      <CategoryDialog
        key={catDialog.category?.id ?? (catDialog.open ? 'new-cat' : 'closed-cat')}
        open={catDialog.open}
        category={catDialog.category}
        categories={categories}
        onClose={() => setCatDialog({ open: false })}
        onSaved={() => setCatDialog({ open: false })}
      />
      <BrandDialog
        key={brandDialog.brand?.id ?? (brandDialog.open ? 'new-brand' : 'closed-brand')}
        open={brandDialog.open}
        brand={brandDialog.brand}
        onClose={() => setBrandDialog({ open: false })}
        onSaved={() => setBrandDialog({ open: false })}
      />

      <Dialog
        open={!!deletingBrand}
        onOpenChange={(o) => {
          if (!o) setDeletingBrand(null);
        }}
        title="Delete brand?"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeletingBrand(null)}>
              Cancel
            </Button>
            <Button variant="destructive" loading={busy} onClick={() => void removeBrand()}>
              Delete brand
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-soft">“{deletingBrand?.name}” will be removed. Brands still linked to products cannot be deleted.</p>
      </Dialog>
    </div>
  );
}
