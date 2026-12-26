'use client';

import React, { useMemo } from 'react';
import { Eye, Power } from 'lucide-react';
import { formatCurrency, formatDate, type FarmerListItem } from '@agriconnect/shared';
import { DataTable, type AdminColumn } from '@/components/data-table';
import { Avatar, Badge, Button } from '@/components/ui';

/** Farmers table with columns, row click and activate/deactivate actions. */
export function FarmersTable({
  farmers,
  loading,
  error,
  busyId,
  onRetry,
  onView,
  onToggleActive,
}: {
  farmers: FarmerListItem[];
  loading: boolean;
  error: string | null;
  busyId: string | null;
  onRetry: () => void;
  onView: (farmerId: string) => void;
  onToggleActive: (farmer: FarmerListItem) => void;
}) {
  const columns = useMemo<AdminColumn<FarmerListItem>[]>(
    () => [
      {
        id: 'farmer',
        header: 'Farmer',
        accessorFn: (f) => `${f.profile.full_name} ${f.profile.phone} ${f.village?.name ?? ''}`,
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <Avatar name={row.original.profile.full_name} />
            <div className="min-w-0">
              <div className="truncate font-bold text-ink">{row.original.profile.full_name}</div>
              <div className="truncate text-[11px] text-ink-muted">+91 {row.original.profile.phone}</div>
            </div>
          </div>
        ),
      },
      {
        id: 'village',
        header: 'Village',
        accessorFn: (f) => `${f.village?.name ?? ''} ${f.village?.taluka ?? ''}`,
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-ink">{row.original.village?.name ?? '—'}</div>
            <div className="text-[11px] text-ink-muted">
              {row.original.village ? `${row.original.village.taluka}, ${row.original.village.district}` : ''}
            </div>
          </div>
        ),
      },
      {
        id: 'cp',
        header: 'Channel partner',
        accessorFn: (f) => f.channel_partner?.full_name ?? '',
        cell: ({ row }) => row.original.channel_partner?.full_name ?? <span className="text-[11px] text-ink-muted">—</span>,
      },
      {
        id: 'agro',
        header: 'Agronomist',
        accessorFn: (f) => f.agronomist?.full_name ?? '',
        cell: ({ row }) => row.original.agronomist?.full_name ?? <span className="text-[11px] text-ink-muted">—</span>,
      },
      {
        id: 'crops',
        header: 'Crops',
        enableSorting: false,
        enableGlobalFilter: false,
        accessorFn: (f) => f.crops.join(', '),
        cell: ({ row }) =>
          row.original.crops.length === 0 ? (
            <span className="text-[11px] text-ink-muted">Not recorded</span>
          ) : (
            <div className="flex max-w-[160px] flex-wrap gap-1">
              {row.original.crops.slice(0, 3).map((c) => (
                <span key={c} className="rounded-md bg-agri-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-agri-700">
                  {c}
                </span>
              ))}
            </div>
          ),
      },
      {
        id: 'orders',
        header: 'Orders',
        accessorKey: 'total_orders',
        cell: ({ row }) => (
          <div>
            <div className="font-bold tabular-nums text-ink">{row.original.total_orders}</div>
            <div className="text-[11px] text-ink-muted">{formatCurrency(row.original.total_spent)}</div>
          </div>
        ),
      },
      {
        id: 'activity',
        header: 'Activity',
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => {
          const f = row.original;
          const active = f.is_active && f.profile.is_active;
          return (
            <div className="flex flex-col items-start gap-1">
              <Badge tone={!active ? 'neutral' : f.ordered_this_season ? 'success' : f.total_orders > 0 ? 'warning' : 'danger'}>
                {!active ? 'Inactive' : f.ordered_this_season ? 'Active buyer' : f.total_orders > 0 ? 'Idle this season' : 'Never purchased'}
              </Badge>
              <span className="text-[10.5px] text-ink-muted">
                {f.last_order_at ? `Last ${formatDate(f.last_order_at, false)}` : 'No orders yet'}
              </span>
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => {
          const f = row.original;
          const active = f.is_active && f.profile.is_active;
          return (
            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="sm" onClick={() => onView(f.id)}>
                <Eye className="size-3.5" /> View
              </Button>
              <Button
                variant={active ? 'dangerOutline' : 'secondary'}
                size="sm"
                loading={busyId === f.id}
                onClick={(e) => { e.stopPropagation(); onToggleActive(f); }}
              >
                <Power className="size-3.5" /> {active ? 'Deactivate' : 'Activate'}
              </Button>
            </div>
          );
        },
      },
    ],
    [busyId, onView, onToggleActive],
  );

  return (
    <DataTable
      data={farmers}
      columns={columns}
      loading={loading}
      error={error}
      onRetry={onRetry}
      searchPlaceholder="Search farmer, phone, village, crops…"
      getRowId={(f) => f.id}
      onRowClick={(f) => onView(f.id)}
      emptyTitle="No farmers in this view"
      emptyMessage="Try clearing filters or register a farmer from a village."
    />
  );
}
