'use client';

import React, { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { cropSolutionSchema, formatCurrency, type ProductListItem } from '@agriconnect/shared';
import { Badge, Button, Dialog, Field, Input, Select } from '@/components/ui';
import { useSaveCropSolution } from '../hooks/useAdminCrops';
import type { SolutionDialogState } from './types';

/** Add/edit recommended solution dialog: optional linked product, per-acre dose and note. */
export function SolutionDialog({
  dialog,
  products,
  productById,
  onClose,
  onSaved,
}: {
  dialog: SolutionDialogState;
  products: ProductListItem[];
  productById: Map<string, ProductListItem>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const solution = dialog?.solution;
  const saveCropSolution = useSaveCropSolution();
  const [productId, setProductId] = useState(solution?.product_id ?? '');
  const [dose, setDose] = useState(solution?.per_acre_dose ?? '');
  const [note, setNote] = useState(solution?.note ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);

  /** Products grouped by category name for the picker optgroups, sorted by category. */
  const grouped = useMemo(() => {
    const map = new Map<string, ProductListItem[]>();
    for (const p of products) {
      const key = p.category?.name ?? 'Other';
      const list = map.get(key) ?? [];
      list.push(p);
      map.set(key, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [products]);

  if (!dialog) return null;

  const chosen = productId ? productById.get(productId) : undefined;

  /** Validates and creates/updates the solution, then notifies the parent. */
  const submit = async () => {
    const parsed = cropSolutionSchema.safeParse({
      problem_id: dialog.problemId,
      product_id: productId || null,
      per_acre_dose: dose,
      note,
    });
    if (!parsed.success) {
      const map: Record<string, string> = {};
      for (const issue of parsed.error.issues) map[String(issue.path[0])] = issue.message;
      setErrors(map);
      return;
    }
    setErrors({});
    setBanner(null);
    try {
      await saveCropSolution.mutateAsync({
        id: solution?.id,
        problem_id: dialog.problemId,
        product_id: parsed.data.product_id || null,
        per_acre_dose: parsed.data.per_acre_dose,
        note: parsed.data.note ?? '',
      });
      toast.success(
        solution ? 'Solution updated' : chosen ? `Solution added · ${chosen.name} can now be added to cart` : 'Solution added',
      );
      onSaved();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not save the solution');
    }
  };

  return (
    <Dialog
      open={dialog.open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={solution ? 'Edit recommended solution' : 'Add recommended solution'}
      description="Link a sellable product so farmers can add the right pack size straight to their cart."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={saveCropSolution.isPending} onClick={() => void submit()}>
            {solution ? 'Save changes' : 'Add solution'}
          </Button>
        </>
      }
    >
      {banner ? (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-700">
          {banner}
        </div>
      ) : null}
      <Field label="Recommended product" error={errors.product_id} hint="Leave unlinked to show general advice only.">
        <Select value={productId} onChange={(e) => setProductId(e.target.value)}>
          <option value="">No product — general advice</option>
          {grouped.map(([category, list]) => (
            <optgroup key={category} label={category}>
              {list.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.brand?.name ?? 'Generic'} · {formatCurrency(p.min_price)}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </Field>
      {chosen ? (
        <div className="mb-4 flex items-center gap-3 rounded-xl border border-agri-200 bg-agri-50/60 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={chosen.images[0] ?? ''}
            alt=""
            className="size-12 shrink-0 rounded-lg border border-line bg-surface object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold text-ink">{chosen.name}</div>
            <div className="text-[11px] text-ink-muted">
              {chosen.category?.name ?? 'Uncategorised'} · {chosen.variants.length} pack
              {chosen.variants.length === 1 ? '' : 's'} · lowest {formatCurrency(chosen.min_price)}
            </div>
          </div>
          {chosen.variants.length === 0 ? <Badge tone="warning">No packs yet</Badge> : null}
        </div>
      ) : null}
      <div className="grid gap-x-4 sm:grid-cols-[180px_1fr]">
        <Field label="Per-acre dose" required error={errors.per_acre_dose}>
          <Input
            value={dose}
            onChange={(e) => setDose(e.target.value)}
            placeholder="e.g. 200 ml / acre"
            error={errors.per_acre_dose}
          />
        </Field>
        <Field label="Note / application guidance" error={errors.note}>
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Spray in the evening at first sign of infestation"
            error={errors.note}
          />
        </Field>
      </div>
      <p className="text-[11.5px] leading-relaxed text-ink-muted">
        In the Agri Connect mobile app, this appears as a one-tap <span className="font-bold">Add to cart</span> under the problem,
        using the product&apos;s default pack. Farmers can change the pack size in the cart.
      </p>
    </Dialog>
  );
}
