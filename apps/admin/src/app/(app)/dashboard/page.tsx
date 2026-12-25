'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Clock,
  IndianRupee,
  MapPin,
  MessageSquare,
  PackageX,
  Receipt,
  ShoppingCart,
  Sprout,
  Users,
  Wallet,
} from 'lucide-react';
import {
  CONSULTATION_TYPE_LABELS,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
  ORDER_SOURCE_LABELS,
  formatCurrency,
  formatCompactCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  toDateKey,
} from '@agriconnect/shared';
import { api } from '@/lib/api';
import { useAdminTheme } from '@/lib/theme';
import { Badge, Button, Card, CardContent, CardHeader, EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from '@/components/ui';
import { ConsultationPill, OrderStatusPill, QueryPill, SourcePill } from '@/components/badges';

const STATUS_BAR_COLORS: Record<string, string> = {
  success: 'bg-agri-500',
  info: 'bg-sky-500',
  warning: 'bg-amber-500',
  danger: 'bg-red-500',
  purple: 'bg-violet-500',
  neutral: 'bg-slate-400',
  green: 'bg-agri-500',
};

export default function DashboardPage() {
  const { colors: themeColors } = useAdminTheme();
  const dashboard = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: () => api.dashboard.getAdminDashboard() });

  const pieColors = [
    themeColors.primary,
    themeColors.treeLight,
    themeColors.accent,
    themeColors.info,
    themeColors.purple,
    themeColors.danger,
  ];

  const tooltipStyle = {
    borderRadius: 12,
    backgroundColor: themeColors.card,
    border: `1px solid ${themeColors.border}`,
    color: themeColors.text,
    boxShadow: '0 10px 30px rgba(14,38,26,0.14)',
    fontSize: 12,
    fontWeight: 600,
  } as const;

  if (dashboard.isLoading) {
    return (
      <div>
        <Skeleton className="mb-5 h-9 w-64" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-[104px] rounded-2xl" />
          ))}
        </div>
        <div className="mt-5 grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-[320px] rounded-2xl lg:col-span-2" />
          <Skeleton className="h-[320px] rounded-2xl" />
        </div>
      </div>
    );
  }

  if (dashboard.isError || !dashboard.data) {
    return <ErrorState title="Dashboard unavailable" message={dashboard.error instanceof Error ? dashboard.error.message : 'Could not load the admin dashboard.'} onRetry={() => void dashboard.refetch()} />;
  }

  const d = dashboard.data;
  const k = d.kpis;
  const maxStatus = Math.max(1, ...d.orders_by_status.map((s) => s.count));
  const today = toDateKey();

  return (
    <div>
      <PageHeader
        title="Command centre"
        description={`Snapshot as of ${formatDate(today)} — inventory, orders, field teams and farmer support at a glance.`}
        actions={
          <>
            <Link href="/orders">
              <Button variant="outline" size="sm">
                <ShoppingCart className="size-3.5" /> View orders
              </Button>
            </Link>
            <Link href="/reports">
              <Button size="sm">
                Open reports <ArrowRight className="size-3.5" />
              </Button>
            </Link>
          </>
        }
      />

      {/* Primary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Revenue (all time)" value={formatCurrency(k.revenue_total)} hint={`${formatCurrency(k.revenue_this_month)} this month`} icon={<IndianRupee className="size-4" />} tone="green" />
        <StatCard label="Orders" value={formatNumber(k.total_orders)} hint={`${k.orders_this_month} this month · ${k.pending_orders} pending`} icon={<Receipt className="size-4" />} tone="blue" />
        <StatCard label="Farmers" value={formatNumber(k.total_farmers)} hint={`${k.active_farmers} active this season`} icon={<Sprout className="size-4" />} tone="purple" />
        <StatCard label="COD pending" value={formatCurrency(k.cod_pending_amount)} hint="Cash to collect on open / payment-pending orders" icon={<Wallet className="size-4" />} tone="amber" />
        <StatCard label="Low stock" value={k.low_stock_count} hint="Variants at or below threshold" icon={<AlertTriangle className="size-4" />} tone="amber" />
        <StatCard label="Out of stock" value={k.out_of_stock_count} hint="Variants with zero available stock" icon={<PackageX className="size-4" />} tone="red" />
        <StatCard label="Open queries" value={k.open_queries} hint="Farmer questions awaiting resolution" icon={<MessageSquare className="size-4" />} tone="blue" />
        <StatCard label="Commission pending" value={formatCurrency(k.pending_commission)} hint={`${formatCurrency(k.total_commission_paid)} marked received`} icon={<IndianRupee className="size-4" />} tone="green" />
      </div>

      {/* Secondary strip */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Channel Partners active', value: k.active_channel_partners, icon: Users },
          { label: 'Agronomists active', value: k.active_agronomists, icon: Users },
          { label: 'Villages covered', value: k.villages_covered, icon: MapPin },
          { label: 'Field staff checked in today', value: `${d.today_attendance.checked_in}/${d.today_attendance.total_staff}`, icon: Clock },
        ].map((s) => (
          <div key={s.label} className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
            <div className="flex size-9 items-center justify-center rounded-xl bg-cream-dark text-ink-soft">
              <s.icon className="size-4" />
            </div>
            <div className="min-w-0">
              <div className="text-lg font-extrabold leading-6 text-ink">{s.value}</div>
              <div className="truncate text-[11px] font-semibold text-ink-muted">{s.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Charts row 1 */}
      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Revenue trend" description="Delivered / payment-confirmed sales by month" />
          <CardContent className="h-[300px] pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={d.sales_by_month} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={themeColors.primary} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={themeColors.primary} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={themeColors.border} vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: themeColors.muted, fontWeight: 600 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: themeColors.muted }} tickFormatter={(v: number) => formatCompactCurrency(Number(v))} width={62} />
                <Tooltip contentStyle={tooltipStyle} formatter={(value) => [formatCurrency(Number(value)), 'Sales']} labelStyle={{ color: themeColors.text }} />
                <Area type="monotone" dataKey="sales" stroke={themeColors.primary} strokeWidth={2.5} fill="url(#salesFill)" activeDot={{ r: 5, strokeWidth: 2, stroke: themeColors.card }} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Orders by source" description="Who raised the order" />
          <CardContent className="h-[300px] pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={d.sales_by_source.filter((s) => s.count > 0)}
                  dataKey="count"
                  nameKey="source"
                  innerRadius={56}
                  outerRadius={86}
                  paddingAngle={3}
                  strokeWidth={2}
                >
                  {d.sales_by_source.filter((s) => s.count > 0).map((entry, i) => (
                    <Cell key={entry.source} fill={pieColors[i % pieColors.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value, name) => {
                    const key = String(name) as keyof typeof ORDER_SOURCE_LABELS;
                    return [`${value} orders`, ORDER_SOURCE_LABELS[key] ?? String(name)];
                  }}
                />
                <Legend
                  formatter={(_value, entry) => {
                    const payload = entry.payload as { source?: string; sales?: number } | undefined;
                    const key = payload?.source as keyof typeof ORDER_SOURCE_LABELS | undefined;
                    return <span className="text-xs font-semibold text-ink-soft">{key ? ORDER_SOURCE_LABELS[key] : ''} · {formatCompactCurrency(Number(payload?.sales ?? 0))}</span>;
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Charts row 2 */}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="Orders by status" description="Where every order stands right now" />
          <CardContent className="space-y-2.5">
            {d.orders_by_status.map((s) => (
              <div key={s.status} className="flex items-center gap-3">
                <div className="w-36 shrink-0 truncate text-xs font-semibold text-ink-soft">{ORDER_STATUS_LABELS[s.status]}</div>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-cream-dark">
                  <div className={`h-full rounded-full ${STATUS_BAR_COLORS[ORDER_STATUS_TONES[s.status]] ?? 'bg-slate-400'}`} style={{ width: `${Math.round((s.count / maxStatus) * 100)}%` }} />
                </div>
                <div className="w-7 shrink-0 text-right text-xs font-extrabold tabular-nums text-ink">{s.count}</div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Sales by category" description="Revenue share across product categories" />
          <CardContent className="h-[300px] pt-2">
            {d.sales_by_category.length === 0 ? (
              <EmptyState title="No sales yet" message="Category performance will appear after the first delivered order." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={d.sales_by_category.slice(0, 8)} layout="vertical" margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={themeColors.border} horizontal={false} />
                  <XAxis type="number" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: themeColors.muted }} tickFormatter={(v: number) => formatCompactCurrency(Number(v))} />
                  <YAxis type="category" dataKey="category" width={92} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: themeColors.textSoft, fontWeight: 600 }} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(value) => [formatCurrency(Number(value)), 'Sales']} cursor={{ fill: themeColors.primaryLight }} />
                  <Bar dataKey="sales" radius={[0, 6, 6, 0]} fill={themeColors.tree} barSize={16} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Top products" description="Best sellers by delivered quantity" />
          <CardContent className="space-y-3">
            {d.top_products.length === 0 ? (
              <EmptyState title="No product sales yet" />
            ) : (
              d.top_products.slice(0, 7).map((p, i) => (
                <div key={p.product_name} className="flex items-center gap-3">
                  <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-agri-100 text-xs font-extrabold text-agri-700">{i + 1}</div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-bold text-ink">{p.product_name}</div>
                    <div className="text-[11px] text-ink-muted">{p.qty} packs sold</div>
                  </div>
                  <div className="shrink-0 text-[13px] font-extrabold tabular-nums text-ink">{formatCurrency(p.sales)}</div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Operational lists */}
      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Recent orders"
            description="Latest orders across all sources"
            action={
              <Link href="/orders" className="text-xs font-bold text-agri-700 hover:underline">
                View all
              </Link>
            }
          />
          {d.recent_orders.length === 0 ? (
            <EmptyState title="No orders yet" />
          ) : (
            <div className="overflow-x-auto scrollbar-thin">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr>
                    {['Order', 'Farmer', 'Source', 'Total', 'Status', 'Payment'].map((h) => (
                      <th key={h} className="whitespace-nowrap border-b border-line bg-cream/70 px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-ink-muted">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {d.recent_orders.slice(0, 7).map((o) => (
                    <tr key={o.id} className="hover:bg-agri-50/50">
                      <td className="border-b border-line/70 px-4 py-2.5">
                        <Link href={`/orders?order=${o.id}`} className="font-bold text-agri-700 hover:underline">
                          {o.order_no}
                        </Link>
                        <div className="text-[11px] text-ink-muted">{formatDate(o.created_at, false)}</div>
                      </td>
                      <td className="border-b border-line/70 px-4 py-2.5">
                        <div className="font-semibold text-ink">{o.farmer_name}</div>
                        <div className="text-[11px] text-ink-muted">{o.village_name ?? '—'}</div>
                      </td>
                      <td className="border-b border-line/70 px-4 py-2.5">
                        <SourcePill source={o.source} />
                      </td>
                      <td className="border-b border-line/70 px-4 py-2.5 font-bold tabular-nums text-ink">{formatCurrency(o.total)}</td>
                      <td className="border-b border-line/70 px-4 py-2.5">
                        <OrderStatusPill status={o.status} />
                      </td>
                      <td className="border-b border-line/70 px-4 py-2.5">
                        <Badge tone={o.payment_status === 'collected' ? 'success' : 'warning'}>{o.payment_status === 'collected' ? 'Collected' : 'Pending'}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Attention needed"
              description="Stock running low or out"
              action={
                <Link href="/inventory" className="text-xs font-bold text-agri-700 hover:underline">
                  Inventory
                </Link>
              }
            />
            <CardContent className="space-y-2.5">
              {d.low_stock.length === 0 ? (
                <p className="text-xs text-ink-muted">All variants are comfortably stocked.</p>
              ) : (
                d.low_stock.slice(0, 6).map((row) => (
                  <div key={row.variant_id} className="flex items-center gap-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
                      <Boxes className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-bold text-ink">{row.product_name}</div>
                      <div className="text-[11px] text-ink-muted">{row.pack_size} · {row.available_qty} available · {row.reserved_qty} reserved</div>
                    </div>
                    <Badge tone={row.stock_status === 'out_of_stock' ? 'danger' : 'warning'}>{row.stock_status === 'out_of_stock' ? 'Out' : 'Low'}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Pending queries"
              description="Farmer questions in the queue"
              action={
                <Link href="/queries" className="text-xs font-bold text-agri-700 hover:underline">
                  Inbox
                </Link>
              }
            />
            <CardContent className="space-y-3">
              {d.pending_queries.length === 0 ? (
                <p className="text-xs text-ink-muted">No open queries. Nice work!</p>
              ) : (
                d.pending_queries.slice(0, 4).map((q) => (
                  <Link key={q.id} href="/queries" className="block rounded-xl border border-line px-3 py-2.5 transition-colors hover:bg-cream/70">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-[13px] font-bold text-ink">{q.subject}</div>
                      <QueryPill status={q.status} />
                    </div>
                    <div className="mt-1 text-[11px] text-ink-muted">
                      {q.farmer_name} · {q.village_name ?? '—'} · {formatDate(q.created_at, false)}
                    </div>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Upcoming consultations"
              description="Requests from farmers"
              action={
                <Link href="/consultations" className="text-xs font-bold text-agri-700 hover:underline">
                  All
                </Link>
              }
            />
            <CardContent className="space-y-3">
              {d.upcoming_consultations.length === 0 ? (
                <p className="text-xs text-ink-muted">No pending consultation requests.</p>
              ) : (
                d.upcoming_consultations.slice(0, 4).map((c) => (
                  <div key={c.id} className="flex items-start gap-2.5 rounded-xl border border-line px-3 py-2.5">
                    <MessageSquare className="mt-0.5 size-4 shrink-0 text-agri-600" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-bold text-ink">
                        {CONSULTATION_TYPE_LABELS[c.type]} · {c.farmer_name}
                      </div>
                      <div className="text-[11px] text-ink-muted">
                        Prefers {formatDate(c.preferred_date)} · {c.village_name ?? '—'}
                      </div>
                    </div>
                    <ConsultationPill status={c.status} />
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <p className="mt-6 text-center text-[11px] text-ink-muted">
        Last refreshed {formatDateTime(new Date())} · {formatNumber(d.orders_by_status.reduce((s, x) => s + x.count, 0))} orders tracked across {d.orders_by_status.filter((s) => s.count > 0).length} statuses
      </p>
    </div>
  );
}
