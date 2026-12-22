'use client';

import React, { useMemo } from 'react';
import { Layers, Pencil, Power } from 'lucide-react';
import { formatCurrency, type ProductListItem } from '@agriconnect/shared';
import { DataTable, type AdminColumn } from '@/components/data-table';
import { Badge, Button } from '@/components/ui';
import { StockPill } from '@/components/badges';

/** Products table: image/name, packs & price, stock, tags, status and row actions. */
export function ProductsTable({
  products,
  loading,
  error,
  busyId,
  onRetry,
  onEdit,
  onOpenPacks,
  onToggleActive,
}: {
  products: ProductListItem[];
  loading: boolean;
  error: string | null;
  busyId: string | null;
  onRetry: () => void;
  onEdit: (product: ProductListItem) => void;
  onOpenPacks: (productId: string) => void;
  onToggleActive: (product: ProductListItem) => void;
}) {
  const columns = useMemo<AdminColumn<ProductListItem>[]>(
    () => [
      {
        id: 'product',
        header: 'Product',
        accessorFn: (p) => `${p.name} ${p.brand?.name ?? ''} ${p.category?.name ?? ''} ${p.crops.join(' ')} ${p.pests.join(' ')} ${p.diseases.join(' ')}`,
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={row.original.images[0] ?? ''} alt="" className="size-11 shrink-0 rounded-xl border border-line bg-cream-dark object-cover" />
            <div className="min-w-0">
              <div className="truncate font-bold text-ink">{row.original.name}</div>
              <div className="truncate text-[11px] text-ink-muted">
                {row.original.brand?.name ?? 'No brand'} · {row.original.category?.name ?? 'Uncategorised'}
              </div>
            </div>
          </div>
        ),
      },
      {
        id: 'packs',
        header: 'Packs & price',
        enableSorting: false,
        enableGlobalFilter: false,
        accessorFn: (p) => p.variants.length,
        cell: ({ row }) => (
          <div>
            <div className="font-semibold tabular-nums text-ink">
              {row.original.min_price === row.original.max_price ? formatCurrency(row.original.min_price) : `${formatCurrency(row.original.min_price)} – ${formatCurrency(row.original.max_price)}`}
            </div>
            <div className="text-[11px] text-ink-muted">
              {row.original.variants.length} pack{row.original.variants.length === 1 ? '' : 's'} · {row.original.variants.map((v) => v.pack_size).join(', ')}
            </div>
          </div>
        ),
      },
      {
        id: 'stock',
        header: 'Stock',
        enableSorting: false,
        enableGlobalFilter: false,
        accessorFn: (p) => p.variants.reduce((s, v) => s + v.available_qty, 0),
        cell: ({ row }) => {
          const variants = row.original.variants;
          const total = variants.reduce((s, v) => s + v.available_qty, 0);
          const reserved = variants.reduce((s, v) => s + v.reserved_qty, 0);
          const worst = variants.some((v) => v.stock_status === 'out_of_stock') ? 'out_of_stock' : variants.some((v) => v.stock_status === 'low_stock') ? 'low_stock' : 'in_stock';
          return (
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold tabular-nums text-ink">{total}</span>
                <StockPill status={worst} />
              </div>
              <div className="text-[11px] text-ink-muted">{reserved} reserved</div>
            </div>
          );
        },
      },
      {
        id: 'tags',
        header: 'Crops / pests / diseases',
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => {
          const p = row.original;
          const tags = [...p.crops.map((t) => ({ t, tone: 'green' as const })), ...p.pests.map((t) => ({ t, tone: 'amber' as const })), ...p.diseases.map((t) => ({ t, tone: 'red' as const }))];
          if (tags.length === 0) return <span className="text-[11px] text-ink-muted">No tags</span>;
          return (
            <div className="flex max-w-[220px] flex-wrap gap-1">
              {tags.slice(0, 5).map((x) => (
                <Badge key={`${x.tone}-${x.t}`} tone={x.tone === 'amber' ? 'warning' : x.tone === 'red' ? 'danger' : 'success'}>
                  {x.t}
                </Badge>
              ))}
              {tags.length > 5 ? <span className="text-[10.5px] font-bold text-ink-muted">+{tags.length - 5}</span> : null}
            </div>
          );
        },
      },
      {
        id: 'status',
        header: 'Status',
        accessorKey: 'is_active',
        cell: ({ row }) => <Badge tone={row.original.is_active ? 'success' : 'neutral'} dot>{row.original.is_active ? 'Live' : 'Paused'}</Badge>,
        sortingFn: (a, b) => Number(a.original.is_active) - Number(b.original.is_active),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="sm" onClick={() => onEdit(row.original)}>
              <Pencil className="size-3.5" /> Edit
            </Button>
            <Button variant="outline" size="sm" onClick={() => onOpenPacks(row.original.id)}>
              <Layers className="size-3.5" /> Packs
            </Button>
            <Button variant={row.original.is_active ? 'dangerOutline' : 'secondary'} size="sm" loading={busyId === row.original.id} onClick={() => onToggleActive(row.original)}>
              <Power className="size-3.5" /> {row.original.is_active ? 'Pause' : 'Publish'}
            </Button>
          </div>
        ),
      },
    ],
    [busyId, onEdit, onOpenPacks, onToggleActive],
  );

  return (
    <DataTable
      data={products}
      columns={columns}
      loading={loading}
      error={error}
      onRetry={onRetry}
      searchPlaceholder="Search product, brand, category, crop, pest, disease…"
      getRowId={(p) => p.id}
      minWidth={980}
      emptyTitle="No products in this view"
      emptyMessage="Add a product with at least one pack size to start selling."
    />
  );
}
