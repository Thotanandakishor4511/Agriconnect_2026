'use client';

import React from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { formatCurrency } from '@agriconnect/shared';
import { Button } from '@/components/ui';
import type { SolutionWithProduct } from './types';

/** One recommended solution card: linked product or general advice, dose and note. */
export function SolutionCard({
  solution,
  onEdit,
  onDelete,
}: {
  solution: SolutionWithProduct;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className={`flex items-start gap-2.5 rounded-xl border p-2.5 ${
        solution.product ? 'border-agri-200 bg-agri-50/50' : 'border-dashed border-line bg-cream/50'
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={solution.product?.image_url ?? ''}
        alt=""
        className="size-11 shrink-0 rounded-lg border border-line bg-surface object-cover"
      />
      <div className="min-w-0 flex-1">
        {solution.product ? (
          <>
            <div className="truncate text-xs font-extrabold text-ink">{solution.product.name}</div>
            <div className="text-[11px] text-ink-muted">
              {formatCurrency(solution.product.price)} · {solution.product.pack_size}
              {!solution.product.in_stock ? ' · out of stock' : ''}
            </div>
          </>
        ) : (
          <div className="text-xs font-bold text-ink-soft">General advice (no product linked)</div>
        )}
        <div className="mt-1 inline-flex rounded-md bg-surface px-1.5 py-0.5 text-[10.5px] font-bold text-agri-700 ring-1 ring-agri-200">
          Dose: {solution.per_acre_dose} / acre
        </div>
        {solution.note ? <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">{solution.note}</p> : null}
      </div>
      <div className="flex shrink-0 flex-col gap-1">
        <Button variant="outline" size="iconSm" onClick={onEdit} aria-label="Edit solution">
          <Pencil className="size-3" />
        </Button>
        <Button variant="dangerOutline" size="iconSm" onClick={onDelete} aria-label="Remove solution">
          <Trash2 className="size-3" />
        </Button>
      </div>
    </div>
  );
}
