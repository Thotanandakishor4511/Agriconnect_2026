'use client';

import React, { useMemo } from 'react';
import { Eye } from 'lucide-react';
import { formatCurrency, formatDate, type OrderWithRelations } from '@agriconnect/shared';
import { DataTable, type AdminColumn } from '@/components/data-table';
import { Button } from '@/components/ui';
import { OrderStatusPill, PaymentPill, SourcePill } from '@/components/badges';

export function OrdersTable({
  orders,
  loading,
  error,
  hasFilters,
  onRetry,
  onManage,
}: {
  orders: OrderWithRelations[];
  loading: boolean;
  error: string | null;
  hasFilters: boolean;
  onRetry: () => void;
  onManage: (orderId: string) => void;
}) {
  const columns = useMemo<AdminColumn<OrderWithRelations>[]>(
    () => [
      {
        id: 'order_no',
        header: 'Order',
        accessorKey: 'order_no',
        cell: ({ row }) => (
          <div>
            <div className="font-bold text-ink">{row.original.order_no}</div>
            <div className="text-[11px] text-ink-muted">{formatDate(row.original.created_at)}</div>
          </div>
        ),
      },
      {
        id: 'farmer',
        header: 'Farmer / village',
        accessorFn: (o) => `${o.farmer_name} ${o.farmer_phone} ${o.village_name ?? ''}`,
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-ink">{row.original.farmer_name}</div>
            <div className="text-[11px] text-ink-muted">
              {row.original.village_name ?? '—'} · +91 {row.original.farmer_phone}
            </div>
          </div>
        ),
      },
      {
        id: 'source',
        header: 'Source',
        accessorKey: 'source',
        cell: ({ row }) => (
          <div>
            <SourcePill source={row.original.source} />
            {row.original.placed_by_name ? <div className="mt-0.5 text-[11px] text-ink-muted">by {row.original.placed_by_name}</div> : null}
          </div>
        ),
      },
      {
        id: 'items',
        header: 'Items',
        enableSorting: false,
        accessorFn: (o) => o.items.reduce((s, i) => s + i.qty, 0),
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-ink">{row.original.items.reduce((s, i) => s + i.qty, 0)} packs</div>
            <div className="max-w-[180px] truncate text-[11px] text-ink-muted">{row.original.items.map((i) => i.product_name).join(', ')}</div>
          </div>
        ),
      },
      {
        id: 'total',
        header: 'Total',
        accessorKey: 'total',
        cell: ({ row }) => (
          <div className="text-right">
            <div className="font-extrabold tabular-nums text-ink">{formatCurrency(row.original.total)}</div>
            {row.original.discount > 0 ? <div className="text-[11px] text-agri-700">−{formatCurrency(row.original.discount)} bulk</div> : null}
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        accessorKey: 'status',
        cell: ({ row }) => <OrderStatusPill status={row.original.status} />,
      },
      {
        id: 'payment',
        header: 'COD',
        accessorKey: 'payment_status',
        cell: ({ row }) => <PaymentPill status={row.original.payment_status} />,
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => (
          <Button
            variant="outline"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              onManage(row.original.id);
            }}
          >
            <Eye className="size-3.5" /> Manage
          </Button>
        ),
      },
    ],
    [onManage],
  );

  return (
    <DataTable
      data={orders}
      columns={columns}
      loading={loading}
      error={error}
      onRetry={onRetry}
      searchPlaceholder="Search order no, farmer, village, product…"
      onRowClick={(o) => onManage(o.id)}
      getRowId={(o) => o.id}
      initialPageSize={10}
      emptyTitle={hasFilters ? 'No orders match these filters' : 'No orders yet'}
      emptyMessage={hasFilters ? 'Try clearing some filters.' : 'Orders placed from the farmer, channel partner and agronomist apps will appear here.'}
    />
  );
}
