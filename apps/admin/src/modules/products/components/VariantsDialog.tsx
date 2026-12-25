'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { Pencil, Plus } from 'lucide-react';
import { formatCurrency, variantSchema, type ProductListItem, type VariantWithStock } from '@agriconnect/shared';
import { Badge, Button, Dialog, Field, Input } from '@/components/ui';
import { StockPill } from '@/components/badges';
import { useSaveVariant, useSetVariantActive } from '../hooks/useAdminProducts';

/** Modal listing a product's pack sizes with add/edit/pause actions. */
export function VariantsDialog({ product, onClose }: { product: ProductListItem | null; onClose: () => void }) {
  const saveVariant = useSaveVariant();
  const setVariantActive = useSetVariantActive();
  const [editing, setEditing] = useState<VariantWithStock | null>(null);
  const [adding, setAdding] = useState(false);
  const [packSize, setPackSize] = useState('');
  const [price, setPrice] = useState('');
  const [openingStock, setOpeningStock] = useState('0');
  const [threshold, setThreshold] = useState('20');
  const [isActive, setIsActive] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (!product) return null;

  /** Opens a blank add-pack form. */
  const startAdd = () => {
    setAdding(true);
    setEditing(null);
    setPackSize('');
    setPrice('');
    setOpeningStock('0');
    setThreshold('20');
    setIsActive(true);
    setErrors({});
    setBanner(null);
  };

  /** Fills the form with an existing pack's values for editing. */
  const startEdit = (v: VariantWithStock) => {
    setEditing(v);
    setAdding(false);
    setPackSize(v.pack_size);
    setPrice(String(v.price));
    setOpeningStock(String(v.available_qty));
    setThreshold(String(v.low_stock_threshold));
    setIsActive(v.is_active);
    setErrors({});
    setBanner(null);
  };

  /** Validates and saves the new/existing pack size. */
  const submit = async () => {
    const parsed = variantSchema.safeParse({
      pack_size: packSize,
      price: Number(price),
      is_active: isActive,
      opening_stock: Number(openingStock),
      low_stock_threshold: Number(threshold),
    });
    if (!parsed.success) {
      const map: Record<string, string> = {};
      for (const issue of parsed.error.issues) map[String(issue.path[0])] = issue.message;
      setErrors(map);
      return;
    }
    setErrors({});
    setBanner(null);
    setBusy('save');
    try {
      await saveVariant.mutateAsync({
        id: editing?.id,
        product_id: product.id,
        pack_size: parsed.data.pack_size,
        price: parsed.data.price,
        is_active: parsed.data.is_active ?? true,
        opening_stock: editing ? undefined : parsed.data.opening_stock ?? 0,
        low_stock_threshold: parsed.data.low_stock_threshold ?? 20,
      });
      toast.success(editing ? 'Pack updated' : `Pack "${parsed.data.pack_size}" added`);
      setAdding(false);
      setEditing(null);
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not save the pack');
    } finally {
      setBusy(null);
    }
  };

  /** Activates or pauses one pack size. */
  const toggle = async (v: VariantWithStock) => {
    setBusy(`toggle-${v.id}`);
    try {
      await setVariantActive.mutateAsync({ variantId: v.id, isActive: !v.is_active });
      toast.success(v.is_active ? 'Pack paused' : 'Pack activated');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update the pack');
    } finally {
      setBusy(null);
    }
  };

  const formOpen = adding || !!editing;

  return (
    <Dialog
      open={!!product}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={`Pack sizes · ${product.name}`}
      description="Each pack size has its own price, stock and low-stock threshold. Opening stock for new packs is recorded as a stock-received ledger entry."
      size="xl"
      footer={
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="overflow-hidden rounded-xl border border-line">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                {['Pack size', 'Price', 'Available', 'Reserved', 'Low at', 'Status', ''].map((h) => (
                  <th key={h} className="whitespace-nowrap border-b border-line bg-cream/70 px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-ink-muted">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {product.variants.map((v) => (
                <tr key={v.id}>
                  <td className="border-b border-line/70 px-3 py-2 font-bold text-ink">{v.pack_size}</td>
                  <td className="border-b border-line/70 px-3 py-2 font-semibold tabular-nums text-ink">{formatCurrency(v.price)}</td>
                  <td className="border-b border-line/70 px-3 py-2 font-extrabold tabular-nums text-ink">{v.available_qty}</td>
                  <td className="border-b border-line/70 px-3 py-2 tabular-nums">{v.reserved_qty}</td>
                  <td className="border-b border-line/70 px-3 py-2 tabular-nums">{v.low_stock_threshold}</td>
                  <td className="border-b border-line/70 px-3 py-2">
                    <div className="flex flex-wrap items-center gap-1">
                      <StockPill status={v.stock_status} />
                      {!v.is_active ? <Badge tone="neutral">Paused</Badge> : null}
                    </div>
                  </td>
                  <td className="border-b border-line/70 px-3 py-2">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button variant="outline" size="sm" onClick={() => startEdit(v)}>
                        <Pencil className="size-3.5" /> Edit
                      </Button>
                      <Button variant={v.is_active ? 'dangerOutline' : 'secondary'} size="sm" loading={busy === `toggle-${v.id}`} onClick={() => void toggle(v)}>
                        {v.is_active ? 'Pause' : 'Activate'}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!formOpen ? (
          <Button variant="secondary" onClick={startAdd}>
            <Plus className="size-4" /> Add pack size
          </Button>
        ) : (
          <div className="rounded-xl border border-line bg-cream/50 p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-sm font-bold text-ink">{editing ? `Edit pack · ${editing.pack_size}` : 'New pack size'}</div>
              <Button variant="ghost" size="sm" onClick={() => { setAdding(false); setEditing(null); }}>
                Cancel
              </Button>
            </div>
            {banner ? <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-700">{banner}</div> : null}
            <div className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Pack size" required error={errors.pack_size}>
                <Input value={packSize} onChange={(e) => setPackSize(e.target.value)} placeholder="e.g. 500 ml / 1 kg / 5 L" error={errors.pack_size} />
              </Field>
              <Field label="Price (₹)" required error={errors.price}>
                <Input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="e.g. 450" inputMode="decimal" error={errors.price} />
              </Field>
              <Field label="Low-stock threshold" required error={errors.low_stock_threshold}>
                <Input value={threshold} onChange={(e) => setThreshold(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" error={errors.low_stock_threshold} />
              </Field>
              {!editing ? (
                <Field label="Opening stock" required error={errors.opening_stock} hint="Added to available stock and the ledger.">
                  <Input value={openingStock} onChange={(e) => setOpeningStock(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" error={errors.opening_stock} />
                </Field>
              ) : (
                <Field label="Current available stock" hint="Use Inventory → Adjust stock to change stock quantities.">
                  <Input value={String(editing.available_qty)} disabled />
                </Field>
              )}
              <div className="flex items-end pb-4">
                <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink-soft">
                  <input type="checkbox" className="size-4 accent-agri-600" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
                  Pack is sellable
                </label>
              </div>
            </div>
            <Button loading={busy === 'save'} onClick={() => void submit()}>
              {editing ? 'Save pack' : <><Plus className="size-4" /> Add pack</>}
            </Button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
