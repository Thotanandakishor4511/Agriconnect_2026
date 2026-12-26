'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowDownUp, Boxes, History, PackageX, PlusCircle, TriangleAlert } from 'lucide-react';
import {
  LEDGER_TYPE_LABELS,
  STOCK_STATUSES,
  STOCK_STATUS_LABELS,
  formatCurrency,
  formatDateTime,
  formatNumber,
  type InventoryRow,
  type LedgerType,
  type StockLedgerRow,
  type Tone,
} from '@agriconnect/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { DataTable, type AdminColumn } from '@/components/data-table';
import { Badge, Button, Card, Dialog, Field, Input, PageHeader, Select, StatCard, Tabs, Textarea } from '@/components/ui';
import { StockPill } from '@/components/badges';

const LEDGER_TONES: Record<LedgerType, Tone> = {
  received: 'success',
  reserved: 'info',
  deducted: 'purple',
  released: 'warning',
  damaged: 'danger',
  adjustment: 'neutral',
};

export default function InventoryPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<'all' | (typeof STOCK_STATUSES)[number]>('all');
  const [adjusting, setAdjusting] = useState<InventoryRow | null>(null);

  const inventory = useQuery({ queryKey: ['inventory', 'admin'], queryFn: () => api.inventory.listInventoryStock({}) });
  const ledger = useQuery({ queryKey: ['inventory', 'ledger'], queryFn: () => api.inventory.listStockLedgerEntries({ limit: 200 }) });

  const all = inventory.data ?? [];
  const filtered = useMemo(() => (status === 'all' ? all : all.filter((r) => r.stock_status === status)), [all, status]);

  const stats = useMemo(() => {
    const low = all.filter((r) => r.stock_status === 'low_stock').length;
    const out = all.filter((r) => r.stock_status === 'out_of_stock').length;
    const available = all.reduce((s, r) => s + r.available_qty, 0);
    const reserved = all.reduce((s, r) => s + r.reserved_qty, 0);
    const value = all.reduce((s, r) => s + r.available_qty * r.price, 0);
    return { low, out, available, reserved, value };
  }, [all]);

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['inventory'], refetchType: 'active' }),
      queryClient.invalidateQueries({ queryKey: ['admin'], refetchType: 'active' }),
      queryClient.invalidateQueries({ queryKey: ['reports'], refetchType: 'active' }),
      queryClient.invalidateQueries({ queryKey: ['products'], refetchType: 'active' }),
    ]);
  };

  const columns = useMemo<AdminColumn<InventoryRow>[]>(
    () => [
      {
        id: 'product',
        header: 'Product / pack',
        accessorFn: (r) => `${r.product_name} ${r.pack_size} ${r.brand_name ?? ''} ${r.category_name ?? ''}`,
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={row.original.image_url ?? ''} alt="" className="size-10 shrink-0 rounded-lg border border-line bg-cream-dark object-cover" />
            <div className="min-w-0">
              <div className="truncate font-bold text-ink">{row.original.product_name}</div>
              <div className="truncate text-[11px] text-ink-muted">
                {row.original.brand_name ?? '—'} · {row.original.pack_size} · {row.original.category_name ?? '—'}
              </div>
            </div>
          </div>
        ),
      },
      { id: 'price', header: 'Price', accessorKey: 'price', cell: ({ row }) => <span className="tabular-nums font-semibold text-ink">{formatCurrency(row.original.price)}</span> },
      {
        id: 'available',
        header: 'Available',
        accessorKey: 'available_qty',
        cell: ({ row }) => <span className="text-base font-extrabold tabular-nums text-ink">{row.original.available_qty}</span>,
      },
      { id: 'reserved', header: 'Reserved', accessorKey: 'reserved_qty', cell: ({ row }) => <span className="tabular-nums text-ink-soft">{row.original.reserved_qty}</span> },
      { id: 'threshold', header: 'Low-stock at', accessorKey: 'low_stock_threshold', cell: ({ row }) => <span className="tabular-nums text-ink-muted">{row.original.low_stock_threshold}</span> },
      {
        id: 'status',
        header: 'Status',
        accessorKey: 'stock_status',
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <StockPill status={row.original.stock_status} />
            {!row.original.is_active ? <Badge tone="neutral">Inactive</Badge> : null}
          </div>
        ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => (
          <Button variant="outline" size="sm" onClick={() => setAdjusting(row.original)}>
            <ArrowDownUp className="size-3.5" /> Adjust stock
          </Button>
        ),
      },
    ],
    [],
  );

  const ledgerColumns = useMemo<AdminColumn<StockLedgerRow>[]>(
    () => [
      {
        id: 'date',
        header: 'When',
        accessorKey: 'created_at',
        cell: ({ row }) => <span className="whitespace-nowrap text-xs text-ink-muted">{formatDateTime(row.original.created_at)}</span>,
      },
      {
        id: 'type',
        header: 'Movement',
        accessorKey: 'type',
        cell: ({ row }) => <Badge tone={LEDGER_TONES[row.original.type]}>{LEDGER_TYPE_LABELS[row.original.type]}</Badge>,
      },
      {
        id: 'product',
        header: 'Product',
        accessorFn: (r) => `${r.product_name} ${r.pack_size}`,
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-ink">{row.original.product_name}</div>
            <div className="text-[11px] text-ink-muted">{row.original.pack_size}</div>
          </div>
        ),
      },
      {
        id: 'qty',
        header: 'Qty',
        accessorKey: 'qty',
        cell: ({ row }) => {
          const sign =
            row.original.type === 'adjustment'
              ? row.original.qty < 0
                ? '−'
                : '+'
              : row.original.type === 'received' || row.original.type === 'released'
                ? '+'
                : '−';
          return <span className="font-bold tabular-nums text-ink">{sign}{Math.abs(row.original.qty)}</span>;
        },
      },
      { id: 'order', header: 'Order', accessorFn: (r) => r.order_no ?? '', cell: ({ row }) => <span className="text-xs font-semibold text-ink-soft">{row.original.order_no ?? '—'}</span> },
      { id: 'by', header: 'By', accessorFn: (r) => r.created_by_name ?? '', cell: ({ row }) => <span className="text-xs text-ink-soft">{row.original.created_by_name ?? 'System'}</span> },
      {
        id: 'note',
        header: 'Note',
        accessorKey: 'note',
        enableSorting: false,
        cell: ({ row }) => <span className="text-xs text-ink-muted">{row.original.note ?? '—'}</span>,
      },
    ],
    [],
  );

  return (
    <div>
      <PageHeader
        title="Inventory"
        description="Available quantity is sellable stock. Placing an order reserves stock; delivery deducts it; cancellation or rejection releases it back."
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Stock value (available)" value={formatCurrency(stats.value)} hint="At current selling price" icon={<Boxes className="size-4" />} tone="green" />
        <StatCard label="Available packs" value={formatNumber(stats.available)} hint={`${formatNumber(stats.reserved)} packs reserved on open orders`} icon={<Boxes className="size-4" />} tone="blue" />
        <StatCard label="Reserved" value={formatNumber(stats.reserved)} hint="In active orders, not yet delivered" icon={<ArrowDownUp className="size-4" />} tone="purple" />
        <StatCard label="Low stock" value={stats.low} hint="At or below low-stock threshold" icon={<TriangleAlert className="size-4" />} tone="amber" />
        <StatCard label="Out of stock" value={stats.out} hint="Zero available packs" icon={<PackageX className="size-4" />} tone="red" />
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <Tabs
            value={status}
            onChange={setStatus}
            tabs={[
              { value: 'all', label: 'All', count: all.length },
              { value: 'in_stock', label: 'In stock', count: all.filter((r) => r.stock_status === 'in_stock').length },
              { value: 'low_stock', label: 'Low stock', count: stats.low },
              { value: 'out_of_stock', label: 'Out of stock', count: stats.out },
            ]}
          />
          <span className="text-[11px] font-semibold text-ink-muted">Sorted with out-of-stock and low-stock first</span>
        </div>
        <DataTable
          data={filtered}
          columns={columns}
          loading={inventory.isLoading}
          error={inventory.isError ? (inventory.error instanceof Error ? inventory.error.message : 'Could not load inventory') : null}
          onRetry={() => void inventory.refetch()}
          searchPlaceholder="Search product, brand, category, pack…"
          getRowId={(r) => r.variant_id}
          emptyTitle="No variants in this view"
          emptyMessage={status !== 'all' ? 'Try another stock filter.' : 'Add products and packs to build your inventory.'}
        />
      </Card>

      <div className="mt-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-ink">
              <History className="size-4 text-agri-600" /> Stock ledger
            </h2>
            <p className="text-xs text-ink-muted">Every reservation, deduction, release, receipt and adjustment — newest first.</p>
          </div>
          <Badge tone="neutral">{ledger.data?.length ?? 0} movements</Badge>
        </div>
        <Card>
          <DataTable
            data={ledger.data ?? []}
            columns={ledgerColumns}
            loading={ledger.isLoading}
            error={ledger.isError ? (ledger.error instanceof Error ? ledger.error.message : 'Could not load the ledger') : null}
            onRetry={() => void ledger.refetch()}
            searchPlaceholder="Search product, order no, note, user…"
            getRowId={(r) => r.id}
            initialPageSize={10}
            emptyTitle="No stock movements yet"
          />
        </Card>
      </div>

      <StockAdjustDialog
        key={adjusting?.variant_id ?? 'closed'}
        row={adjusting}
        onClose={() => setAdjusting(null)}
        onSaved={() => {
          setAdjusting(null);
          void refresh();
        }}
      />
    </div>
  );
}

function StockAdjustDialog({ row, onClose, onSaved }: { row: InventoryRow | null; onClose: () => void; onSaved: () => void }) {
  const admin = useAuth((s) => s.profile);
  const [type, setType] = useState<'received' | 'damaged' | 'adjustment'>('received');
  const [qty, setQty] = useState('10');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!row) return null;

  const parsedQty = Number(qty);
  const delta = type === 'adjustment' ? parsedQty : type === 'received' ? parsedQty : -parsedQty;
  const preview = Number.isFinite(delta) ? row.available_qty + delta : row.available_qty;

  const submit = async () => {
    if (!admin) return;
    if (!Number.isInteger(parsedQty) || parsedQty === 0) {
      setError(type === 'adjustment' ? 'Enter a non-zero whole number (negative reduces stock)' : 'Enter a whole number greater than 0');
      return;
    }
    if (type !== 'adjustment' && parsedQty < 1) {
      setError('Quantity must be at least 1');
      return;
    }
    if (preview < 0) {
      setError(`This would make stock negative (only ${row.available_qty} available)`);
      return;
    }
    if (note.trim().length < 3) {
      setError('Add a short note (at least 3 characters) explaining the movement');
      return;
    }
    setError(null);
    setBanner(null);
    setBusy(true);
    try {
      await api.inventory.adjustInventoryStock({ variantId: row.variant_id, type, qty: parsedQty, note: note.trim(), profileId: admin.id });
      toast.success(`Stock updated · ${row.product_name} (${row.pack_size}) now has ${preview} available`);
      onSaved();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not adjust the stock');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={!!row}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title="Adjust stock"
      description={`${row.product_name} · ${row.pack_size}`}
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            <PlusCircle className="size-4" /> Apply movement
          </Button>
        </>
      }
    >
      {banner ? <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-700">{banner}</div> : null}
      <div className="mb-4 grid grid-cols-3 gap-2 rounded-xl border border-line bg-cream/50 p-3 text-center">
        <div>
          <div className="text-[10.5px] font-bold uppercase tracking-wide text-ink-muted">Available</div>
          <div className="text-lg font-extrabold text-ink">{row.available_qty}</div>
        </div>
        <div>
          <div className="text-[10.5px] font-bold uppercase tracking-wide text-ink-muted">Reserved</div>
          <div className="text-lg font-extrabold text-ink">{row.reserved_qty}</div>
        </div>
        <div>
          <div className="text-[10.5px] font-bold uppercase tracking-wide text-ink-muted">After movement</div>
          <div className={`text-lg font-extrabold ${preview < 0 ? 'text-red-600' : preview === 0 ? 'text-amber-600' : 'text-agri-700'}`}>{Number.isFinite(preview) ? preview : '—'}</div>
        </div>
      </div>
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="Movement type" required>
          <Select value={type} onChange={(e) => setType(e.target.value as typeof type)}>
            <option value="received">Stock received (+ adds to available)</option>
            <option value="damaged">Damaged / written off (− reduces available)</option>
            <option value="adjustment">Manual adjustment (+/− correction)</option>
          </Select>
        </Field>
        <Field label="Quantity" required hint={type === 'adjustment' ? 'Use a negative number to reduce stock' : 'Whole packs'}>
          <Input value={qty} onChange={(e) => setQty(e.target.value.replace(/[^0-9-]/g, ''))} inputMode="numeric" error={error ?? undefined} />
        </Field>
      </div>
      <Field label="Note" required>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={type === 'received' ? 'e.g. GRN-204 · new consignment from distributer' : type === 'damaged' ? 'e.g. Water-damaged bags in godown' : 'e.g. Physical count correction'} />
      </Field>
      <p className="text-[11.5px] leading-relaxed text-ink-muted">
        Adjustments only change <span className="font-bold">available</span> stock. Reserved stock belongs to open orders and is finalised when those orders are delivered or cancelled. Low and out-of-stock alerts notify all admins.
      </p>
    </Dialog>
  );
}
