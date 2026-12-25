'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  BarChart3,
  Boxes,
  CalendarCheck,
  ClipboardList,
  Download,
  IndianRupee,
  Search,
  ShoppingCart,
  Sprout,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  REPORT_RANGES,
  REPORT_RANGE_LABELS,
  formatDateTime,
  type ReportId,
  type ReportRange,
} from '@agriconnect/shared';
import { api } from '@/lib/api';
import { Badge, Button, Card, EmptyState, PageHeader, Select, Spinner } from '@/components/ui';
import { downloadCsv } from '@/lib/utils';

const REPORTS: { id: ReportId; title: string; blurb: string; icon: LucideIcon; tint: string }[] = [
  { id: 'farmers', title: 'Farmer report', blurb: 'Registered farmers, mapping, crops and lifetime spend.', icon: Users, tint: 'bg-agri-100 text-agri-700' },
  { id: 'orders', title: 'Order report', blurb: 'Every order in the period with status and payment state.', icon: ShoppingCart, tint: 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300' },
  { id: 'sales_by_product', title: 'Sales by product', blurb: 'Units sold, revenue and orders per product & pack.', icon: Sprout, tint: 'bg-lime-50 text-lime-700 dark:bg-lime-950/50 dark:text-lime-300' },
  { id: 'channel_partner_performance', title: 'Channel Partner performance', blurb: 'Farmers, orders, sales and commission per Channel Partner.', icon: Wallet, tint: 'bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300' },
  { id: 'agronomist_performance', title: 'Agronomist performance', blurb: 'Visits, queries, consultations and commission per agronomist.', icon: ClipboardList, tint: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300' },
  { id: 'field_activity', title: 'Field activity', blurb: 'Attendance, check-ins and visits by field staff.', icon: CalendarCheck, tint: 'bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300' },
  { id: 'inventory', title: 'Inventory report', blurb: 'Available, reserved and stock value by pack with status.', icon: Boxes, tint: 'bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300' },
  { id: 'commissions', title: 'Commission report', blurb: 'Commission entries by beneficiary, role and status.', icon: IndianRupee, tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' },
];

const ALIGN_CLASS: Record<'left' | 'right', string> = {
  right: 'text-right tabular-nums',
  left: 'text-left',
};

export default function ReportsPage() {
  const [reportId, setReportId] = useState<ReportId>('sales_by_product');
  const [range, setRange] = useState<ReportRange>('yearly');
  const [search, setSearch] = useState('');

  const report = useQuery({
    queryKey: ['reports', reportId, range],
    queryFn: () => api.reports.getReportResultById(reportId, range),
  });

  const meta = REPORTS.find((r) => r.id === reportId) ?? REPORTS[0];
  const data = report.data;
  const columns = data?.columns ?? [];

  const filteredRows = useMemo(() => {
    const rows = data?.rows ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => columns.some((c) => String(row[c.key] ?? '').toLowerCase().includes(q)));
  }, [data, search, columns]);

  const exportCsv = () => {
    if (!data) return;
    if (filteredRows.length === 0) {
      toast.error('Nothing to export in this view');
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsv(`agriconnect-${reportId}-${range}-${stamp}.csv`, data.columns, filteredRows);
    toast.success(`Exported ${filteredRows.length} row${filteredRows.length === 1 ? '' : 's'} to CSV`);
  };

  return (
    <div>
      <PageHeader
        title="Reports & exports"
        description="Operational and performance reports across the whole platform. Pick a report and period, then export the current view to CSV."
        actions={
          <Button variant="outline" onClick={exportCsv} disabled={!data || filteredRows.length === 0}>
            <Download className="size-4" /> Export CSV
          </Button>
        }
      />

      <div className="mb-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        {REPORTS.map((r) => {
          const Icon = r.icon;
          const active = r.id === reportId;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                setReportId(r.id);
                setSearch('');
              }}
              className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                active ? 'border-agri-500 bg-agri-50 ring-2 ring-agri-500/20' : 'border-line bg-surface hover:border-agri-200 hover:bg-cream/40'
              }`}
            >
              <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${r.tint}`}>
                <Icon className="size-4.5" />
              </span>
              <span className="min-w-0">
                <span className={`block text-[13px] font-extrabold ${active ? 'text-agri-700' : 'text-ink'}`}>{r.title}</span>
                <span className="mt-0.5 block text-[11px] leading-snug text-ink-muted">{r.blurb}</span>
              </span>
            </button>
          );
        })}
      </div>

      <Card>
        <div className="border-b border-line px-5 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-extrabold text-ink">{data?.title ?? meta.title}</h2>
                <Badge tone="green">{REPORT_RANGE_LABELS[range]}</Badge>
              </div>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-muted">{data?.description ?? meta.blurb}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-ink-muted" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter rows…"
                  aria-label="Filter report rows"
                  className="h-9 w-52 rounded-xl border border-line bg-surface pl-8 pr-8 text-xs font-medium text-ink outline-none transition placeholder:text-ink-muted focus:border-agri-500 focus:ring-2 focus:ring-agri-500/20"
                />
                {search ? (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-ink-muted hover:text-ink"
                    aria-label="Clear filter"
                  >
                    <X className="size-3.5" />
                  </button>
                ) : null}
              </div>
              <div className="w-40">
                <Select value={range} onChange={(e) => setRange(e.target.value as ReportRange)} aria-label="Report period" className="h-9 text-xs">
                  {REPORT_RANGES.map((r) => (
                    <option key={r} value={r}>
                      {REPORT_RANGE_LABELS[r]}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </div>
        </div>

        {report.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-20 text-sm font-medium text-ink-muted">
            <Spinner className="size-4" /> Building report…
          </div>
        ) : report.isError ? (
          <div className="p-8">
            <EmptyState
              icon={<BarChart3 className="size-5" />}
              title="Could not build this report"
              message={report.error instanceof Error ? report.error.message : 'Something went wrong while fetching report data.'}
              action={
                <Button variant="outline" onClick={() => void report.refetch()}>
                  Try again
                </Button>
              }
            />
          </div>
        ) : !data || data.rows.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<BarChart3 className="size-5" />}
              title="No data for this period"
              message={`Try a wider period than ${REPORT_RANGE_LABELS[range].toLowerCase()}, or check back once more activity is recorded.`}
              action={
                range !== 'yearly' ? (
                  <Button variant="outline" onClick={() => setRange('yearly')}>
                    Show this year
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<Search className="size-5" />}
              title="No rows match your filter"
              message={`Nothing matched “${search}”.`}
              action={
                <Button variant="outline" onClick={() => setSearch('')}>
                  Clear filter
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto scrollbar-thin">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr>
                    {columns.map((c) => (
                      <th
                        key={c.key}
                        scope="col"
                        className={`whitespace-nowrap border-b border-line bg-cream/70 px-4 py-2.5 text-[11px] font-extrabold uppercase tracking-wider text-ink-muted ${
                          c.align === 'right' ? 'text-right' : 'text-left'
                        }`}
                      >
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((row, index) => (
                    <tr key={index} className="transition-colors hover:bg-cream/40">
                      {columns.map((c, colIndex) => {
                        const value = row[c.key];
                        const align = ALIGN_CLASS[c.align ?? 'left'] ?? 'text-left';
                        return (
                          <td
                            key={c.key}
                            className={`whitespace-nowrap border-b border-line/60 px-4 py-2.5 ${align} ${
                              colIndex === 0 ? 'font-bold text-ink' : 'text-ink-soft'
                            }`}
                          >
                            {value === null || value === undefined || value === '' ? <span className="text-ink-muted">—</span> : String(value)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[11px] font-medium text-ink-muted">
              <span>
                Showing {filteredRows.length} of {data.rows.length} row{data.rows.length === 1 ? '' : 's'}
                {search.trim() ? ` (filtered by “${search.trim()}”)` : ''} · {REPORT_RANGE_LABELS[range]}
              </span>
              <span>Generated {formatDateTime(new Date().toISOString())}</span>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
