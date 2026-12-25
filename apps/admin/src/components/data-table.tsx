'use client';

import React, { useMemo, useState, type ReactNode } from 'react';
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { ArrowUpDown, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { EmptyState, TableSkeleton } from './ui';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AdminColumn<T> = ColumnDef<T, any>;

export function DataTable<T>({
  data,
  columns,
  loading,
  error,
  onRetry,
  searchPlaceholder = 'Search…',
  enableSearch = true,
  toolbar,
  emptyTitle = 'Nothing here yet',
  emptyMessage,
  emptyAction,
  initialPageSize = 10,
  onRowClick,
  getRowId,
  minWidth,
}: {
  data: T[];
  columns: AdminColumn<T>[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  searchPlaceholder?: string;
  enableSearch?: boolean;
  toolbar?: ReactNode;
  emptyTitle?: string;
  emptyMessage?: string;
  emptyAction?: ReactNode;
  initialPageSize?: number;
  onRowClick?: (row: T) => void;
  getRowId?: (row: T) => string;
  minWidth?: number;
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState('');

  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getRowId,
    initialState: { pagination: { pageSize: initialPageSize, pageIndex: 0 } },
    autoResetPageIndex: true,
  });

  const rows = table.getRowModel().rows;
  const filteredCount = table.getFilteredRowModel().rows.length;
  const pageCount = Math.max(1, table.getPageCount());
  const pageIndex = table.getState().pagination.pageIndex;
  const pageSize = table.getState().pagination.pageSize;
  const from = filteredCount === 0 ? 0 : pageIndex * pageSize + 1;
  const to = Math.min(filteredCount, (pageIndex + 1) * pageSize);

  const headers = useMemo(() => table.getHeaderGroups(), [table]);

  if (loading) return <TableSkeleton rows={6} cols={Math.min(columns.length, 6)} />;
  if (error) {
    return (
      <EmptyState
        title="Could not load data"
        message={error}
        action={
          onRetry ? (
            <button type="button" onClick={onRetry} className="cursor-pointer rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-bold text-ink hover:bg-cream-dark">
              Try again
            </button>
          ) : undefined
        }
      />
    );
  }

  const total = data.length;

  return (
    <div>
      {enableSearch || toolbar ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          {enableSearch ? (
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
              <input
                value={globalFilter}
                onChange={(e) => setGlobalFilter(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="h-9 w-full rounded-xl border border-line bg-cream/50 pl-9 pr-8 text-sm text-ink placeholder:text-ink-muted/70 focus:border-agri-500 focus:bg-surface focus:outline-none focus:ring-2 focus:ring-agri-500/20"
              />
              {globalFilter ? (
                <button
                  type="button"
                  onClick={() => setGlobalFilter('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-ink-muted hover:text-ink"
                  aria-label="Clear search"
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </div>
          ) : (
            <div />
          )}
          {toolbar ? <div className="flex flex-wrap items-center gap-2">{toolbar}</div> : null}
        </div>
      ) : null}

      {total === 0 ? (
        <EmptyState title={emptyTitle} message={emptyMessage} action={emptyAction} />
      ) : rows.length === 0 ? (
        <EmptyState icon={<Search className="size-6" />} title="No matching rows" message="Try a different search term." action={<button type="button" onClick={() => setGlobalFilter('')} className="cursor-pointer rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-bold text-ink hover:bg-cream-dark">Clear search</button>} />
      ) : (
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full border-collapse text-left text-sm" style={minWidth ? { minWidth } : { minWidth: 720 }}>
            <thead>
              {headers.map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const sorted = header.column.getIsSorted();
                    return (
                      <th key={header.id} className="whitespace-nowrap border-b border-line bg-cream/70 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wide text-ink-muted">
                        {header.isPlaceholder ? null : canSort ? (
                          <button type="button" onClick={header.column.getToggleSortingHandler()} className="inline-flex cursor-pointer items-center gap-1 hover:text-ink">
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            <ArrowUpDown className={cn('size-3', sorted && 'text-agri-600')} />
                          </button>
                        ) : (
                          flexRender(header.column.columnDef.header, header.getContext())
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id}
                  onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                  className={cn('transition-colors hover:bg-agri-50/60', onRowClick && 'cursor-pointer')}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="border-b border-line/70 px-4 py-2.5 align-middle text-ink-soft">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {total > 0 && filteredCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-ink-muted">
          <div>
            Showing <span className="font-bold text-ink">{from}–{to}</span> of <span className="font-bold text-ink">{filteredCount}</span>
            {filteredCount !== total ? <span> (filtered from {total})</span> : null}
          </div>
          <div className="flex items-center gap-2">
            <select
              value={pageSize}
              onChange={(e) => table.setPageSize(Number(e.target.value))}
              className="h-8 cursor-pointer rounded-lg border border-line bg-surface px-2 text-xs font-semibold text-ink-soft focus:outline-none"
              aria-label="Rows per page"
            >
              {[10, 20, 50].map((n) => (
                <option key={n} value={n}>
                  {n} / page
                </option>
              ))}
            </select>
            <button type="button" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} className="flex size-8 cursor-pointer items-center justify-center rounded-lg border border-line bg-surface text-ink-soft hover:bg-cream-dark disabled:cursor-not-allowed disabled:opacity-40" aria-label="Previous page">
              <ChevronLeft className="size-4" />
            </button>
            <span className="min-w-[64px] text-center font-semibold text-ink-soft">
              {pageIndex + 1} / {pageCount}
            </span>
            <button type="button" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} className="flex size-8 cursor-pointer items-center justify-center rounded-lg border border-line bg-surface text-ink-soft hover:bg-cream-dark disabled:cursor-not-allowed disabled:opacity-40" aria-label="Next page">
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
