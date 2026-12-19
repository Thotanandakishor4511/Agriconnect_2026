'use client';

import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Ban, CheckCircle2, Eye, Filter, RotateCcw } from 'lucide-react';
import {
  ORDER_SOURCES,
  ORDER_SOURCE_LABELS,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  ORDER_TRANSITIONS,
  formatCurrency,
  formatDate,
  formatDateTime,
  type OrderSource,
  type OrderStatus,
  type OrderWithRelations,
  type PaymentStatus,
} from '@agriconnect/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { DataTable, type AdminColumn } from '@/components/data-table';
import { Badge, Button, Card, Dialog, EmptyState, Field, Input, PageHeader, Select, Textarea } from '@/components/ui';
import { OrderStatusPill, PaymentPill, SourcePill } from '@/components/badges';

const NEXT_LABELS: Partial<Record<OrderStatus, string>> = {
  under_review: 'Start review',
  on_hold: 'Put on hold',
  accepted: 'Accept order',
  processing: 'Start processing',
  ready_for_delivery: 'Ready for delivery',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered — cash collected',
  payment_pending: 'Delivered — payment pending',
  payment_confirmed: 'Payment collected & confirm',
};

export default function OrdersPage() {
  return (
    <React.Suspense fallback={<div className="skeleton h-72 rounded-2xl" />}>
      <OrdersContent />
    </React.Suspense>
  );
}

function OrdersContent() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<string>('');
  const [source, setSource] = useState<string>('');
  const [payment, setPayment] = useState<string>('');
  const [openId, setOpenId] = useState<string | null>(searchParams.get('order'));

  const orders = useQuery({ queryKey: ['orders', 'admin'], queryFn: () => api.orders.list({}) });

  const filtered = useMemo(() => {
    return (orders.data ?? []).filter((o) => {
      if (status && o.status !== status) return false;
      if (source && o.source !== source) return false;
      if (payment && o.payment_status !== payment) return false;
      return true;
    });
  }, [orders.data, status, source, payment]);

  const hasFilters = !!(status || source || payment);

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
              setOpenId(row.original.id);
            }}
          >
            <Eye className="size-3.5" /> Manage
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <div>
      <PageHeader
        title="Orders"
        description="Every order from farmers, channel partners and agronomists. Click a row to update status, collect COD and view the timeline."
        actions={
          <Badge tone="info">
            {filtered.length} of {orders.data?.length ?? 0} orders
          </Badge>
        }
      />

      <Card>
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3">
          <div className="w-44">
            <Field label="Status" className="mb-0">
              <Select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">All statuses</option>
                {ORDER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {ORDER_STATUS_LABELS[s]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="w-40">
            <Field label="Source" className="mb-0">
              <Select value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="">All sources</option>
                {ORDER_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {ORDER_SOURCE_LABELS[s]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="w-40">
            <Field label="Payment (COD)" className="mb-0">
              <Select value={payment} onChange={(e) => setPayment(e.target.value)}>
                <option value="">All</option>
                <option value="pending">Pending</option>
                <option value="collected">Collected</option>
              </Select>
            </Field>
          </div>
          {hasFilters ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setStatus('');
                setSource('');
                setPayment('');
              }}
            >
              <RotateCcw className="size-3.5" /> Clear filters
            </Button>
          ) : (
            <span className="inline-flex items-center gap-1.5 pb-2.5 text-[11px] font-semibold text-ink-muted">
              <Filter className="size-3.5" /> Use the search box to find an order no, farmer or village
            </span>
          )}
        </div>
        <DataTable
          data={filtered}
          columns={columns}
          loading={orders.isLoading}
          error={orders.isError ? (orders.error instanceof Error ? orders.error.message : 'Could not load orders') : null}
          onRetry={() => void orders.refetch()}
          searchPlaceholder="Search order no, farmer, village, product…"
          onRowClick={(o) => setOpenId(o.id)}
          getRowId={(o) => o.id}
          initialPageSize={10}
          emptyTitle={hasFilters ? 'No orders match these filters' : 'No orders yet'}
          emptyMessage={hasFilters ? 'Try clearing some filters.' : 'Orders placed from the farmer, channel partner and agronomist apps will appear here.'}
        />
      </Card>

      <OrderDetailDialog orderId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

function OrderDetailDialog({ orderId, onClose }: { orderId: string | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const profile = useAuth((s) => s.profile);
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [cancelMode, setCancelMode] = useState<null | 'cancelled' | 'rejected'>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const detail = useQuery({
    queryKey: ['orders', 'admin', orderId],
    queryFn: () => api.orders.get(orderId as string),
    enabled: !!orderId,
  });

  const order = detail.data ?? null;
  const close = () => {
    setNote('');
    setReason('');
    setCancelMode(null);
    onClose();
  };

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['orders'] }),
      queryClient.invalidateQueries({ queryKey: ['admin'] }),
      queryClient.invalidateQueries({ queryKey: ['inventory'] }),
      queryClient.invalidateQueries({ queryKey: ['commissions'] }),
      queryClient.invalidateQueries({ queryKey: ['reports'] }),
    ]);
  };

  const move = async (next: OrderStatus, withNote?: string) => {
    if (!order || !profile) return;
    setBusy(next);
    try {
      await api.orders.updateStatus({
        orderId: order.id,
        status: next,
        note: withNote?.trim() || undefined,
        actor: profile,
        paymentCollected: next === 'payment_confirmed' || next === 'delivered',
      });
      toast.success(`Order moved to "${ORDER_STATUS_LABELS[next]}"`);
      setNote('');
      setReason('');
      setCancelMode(null);
      await refreshAll();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update the order');
    } finally {
      setBusy(null);
    }
  };

  const nextStatuses = order ? (ORDER_TRANSITIONS[order.status] ?? []).filter((s) => s !== 'cancelled' && s !== 'rejected') : [];
  const canCancel = order ? (ORDER_TRANSITIONS[order.status] ?? []).includes('cancelled') : false;
  const canReject = order ? (ORDER_TRANSITIONS[order.status] ?? []).includes('rejected') : false;
  const closed = order ? nextStatuses.length === 0 && !canCancel && !canReject : false;

  return (
    <Dialog
      open={!!orderId}
      onOpenChange={(open) => {
        if (!open) close();
      }}
      title={order ? `Order ${order.order_no}` : 'Order details'}
      description={order ? `Placed ${formatDateTime(order.created_at)} · ${ORDER_SOURCE_LABELS[order.source]} order` : 'Loading order…'}
      size="xl"
      footer={
        order ? (
          <>
            <Button variant="outline" onClick={close}>
              Close
            </Button>
          </>
        ) : undefined
      }
    >
      {detail.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="skeleton h-12" />
          ))}
        </div>
      ) : detail.isError || !order ? (
        <EmptyState title="Order not found" message={detail.error instanceof Error ? detail.error.message : 'This order may have been removed.'} />
      ) : (
        <div className="space-y-5">
          {/* Status strip */}
          <div className="flex flex-wrap items-center gap-2">
            <OrderStatusPill status={order.status} />
            <PaymentPill status={order.payment_status} />
            <SourcePill source={order.source} />
            {order.is_on_hold ? <Badge tone="warning">On hold</Badge> : null}
            <span className="ml-auto text-xs text-ink-muted">
              COD <span className="font-extrabold text-ink">{formatCurrency(order.total)}</span>
            </span>
          </div>

          {order.status === 'payment_pending' ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] font-semibold text-amber-800">
              This order was delivered with cash pending. Collect {formatCurrency(order.total)} from the farmer and confirm payment — commission is already generated on delivery.
            </div>
          ) : null}

          {/* Actions */}
          <div className="rounded-2xl border border-line bg-cream/50 p-4">
            <div className="mb-3 text-sm font-bold text-ink">Manage status</div>
            {closed ? (
              <p className="text-xs text-ink-muted">
                This order is closed ({ORDER_STATUS_LABELS[order.status]}). Stock and commissions have been finalised.
              </p>
            ) : cancelMode ? (
              <div className="space-y-3">
                <div className={`rounded-xl border px-3 py-2 text-xs font-semibold ${cancelMode === 'rejected' ? 'border-red-200 bg-red-50 text-red-700' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
                  {cancelMode === 'rejected' ? 'Rejecting' : 'Cancelling'} this order releases the reserved stock back to available inventory. The farmer is notified.
                </div>
                <Field label="Reason (required, shown in the timeline)" required className="mb-0">
                  <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Farmer requested cancellation / product unavailable" />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant={cancelMode === 'rejected' ? 'destructive' : 'outline'}
                    className={cancelMode === 'cancelled' ? 'border-red-200 text-red-600 hover:bg-red-50' : ''}
                    loading={busy === cancelMode}
                    onClick={() => {
                      if (reason.trim().length < 5) {
                        toast.error('Please add a reason (at least 5 characters)');
                        return;
                      }
                      void move(cancelMode, reason.trim());
                    }}
                  >
                    {cancelMode === 'rejected' ? 'Confirm rejection' : 'Confirm cancellation'}
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setCancelMode(null);
                      setReason('');
                    }}
                  >
                    Back
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {nextStatuses.length > 0 ? (
                  <>
                    {order.status === 'out_for_delivery' || order.status === 'payment_pending' ? (
                      <p className="mb-2 text-xs text-ink-muted">
                        {order.status === 'out_for_delivery'
                          ? 'Delivery deducts reserved stock and generates role-based commissions. Choose whether cash was collected.'
                          : 'Confirm that the balance cash has been collected from the farmer.'}
                      </p>
                    ) : null}
                    <Field label="Note for the timeline (optional)" className="mb-3">
                      <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Packed and handed to delivery partner" />
                    </Field>
                    <div className="flex flex-wrap gap-2">
                      {nextStatuses.map((s) => (
                        <Button
                          key={s}
                          size="sm"
                          variant={s === 'on_hold' || s === 'payment_pending' ? 'outline' : 'default'}
                          loading={busy === s}
                          disabled={!!busy}
                          onClick={() => void move(s, note)}
                        >
                          {s === 'delivered' || s === 'payment_confirmed' ? <CheckCircle2 className="size-3.5" /> : null}
                          {NEXT_LABELS[s] ?? ORDER_STATUS_LABELS[s]}
                        </Button>
                      ))}
                    </div>
                  </>
                ) : null}
                {canCancel || canReject ? (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                    {canReject ? (
                      <Button
                        size="sm"
                        variant="dangerOutline"
                        onClick={() => {
                          setCancelMode('rejected');
                          setReason('');
                        }}
                      >
                        <Ban className="size-3.5" /> Reject order
                      </Button>
                    ) : null}
                    {canCancel ? (
                      <Button
                        size="sm"
                        variant="dangerOutline"
                        onClick={() => {
                          setCancelMode('cancelled');
                          setReason('');
                        }}
                      >
                        <Ban className="size-3.5" /> Cancel order
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}
          </div>

          {/* People */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line p-3.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">Farmer</div>
              <div className="mt-1 text-sm font-bold text-ink">{order.farmer_name}</div>
              <div className="text-xs text-ink-muted">+91 {order.farmer_phone} · {order.village_name ?? '—'}</div>
              {order.delivery_address ? <div className="mt-1.5 text-xs leading-relaxed text-ink-soft">{order.delivery_address}</div> : null}
            </div>
            <div className="rounded-xl border border-line p-3.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">Routing</div>
              <div className="mt-1.5 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <div className="text-ink-muted">Placed by</div>
                  <div className="font-bold text-ink">{order.placed_by_name ?? '—'}</div>
                </div>
                <div>
                  <div className="text-ink-muted">Channel partner</div>
                  <div className="font-bold text-ink">{order.channel_partner_name ?? 'Not assigned'}</div>
                </div>
                <div>
                  <div className="text-ink-muted">Agronomist</div>
                  <div className="font-bold text-ink">{order.agronomist_name ?? 'Not assigned'}</div>
                </div>
                <div>
                  <div className="text-ink-muted">Village</div>
                  <div className="font-bold text-ink">{order.village_name ?? '—'}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Items & bill */}
          <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
            <div className="overflow-hidden rounded-xl border border-line">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    {['Product', 'Pack', 'Unit price', 'Qty', 'Line total'].map((h, i) => (
                      <th key={h} className={`whitespace-nowrap border-b border-line bg-cream/70 px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-ink-muted ${i >= 2 ? 'text-right' : ''}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item) => (
                    <tr key={item.id}>
                      <td className="border-b border-line/70 px-3 py-2 font-semibold text-ink">{item.product_name}</td>
                      <td className="border-b border-line/70 px-3 py-2 text-xs text-ink-muted">{item.pack_size}</td>
                      <td className="border-b border-line/70 px-3 py-2 text-right tabular-nums">{formatCurrency(item.unit_price)}</td>
                      <td className="border-b border-line/70 px-3 py-2 text-right tabular-nums">{item.qty}</td>
                      <td className="border-b border-line/70 px-3 py-2 text-right font-bold tabular-nums text-ink">{formatCurrency(item.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="rounded-xl border border-line p-4">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between text-ink-soft">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatCurrency(order.subtotal)}</span>
                </div>
                <div className="flex justify-between text-ink-soft">
                  <span>Bulk discount (5% over ₹5,000)</span>
                  <span className="tabular-nums text-agri-700">− {formatCurrency(order.discount)}</span>
                </div>
                <div className="flex justify-between border-t border-line pt-2 text-base font-extrabold text-ink">
                  <span>Total (COD)</span>
                  <span className="tabular-nums">{formatCurrency(order.total)}</span>
                </div>
                <div className="flex justify-between text-xs text-ink-muted">
                  <span>Payment</span>
                  <span>{order.payment_status === 'collected' ? 'Collected' : 'Pending at delivery'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Timeline */}
          <div>
            <div className="mb-2 text-sm font-bold text-ink">Order timeline</div>
            <ol className="space-y-2.5 border-l-2 border-line pl-4">
              {[...order.history].reverse().map((h) => (
                <li key={h.id} className="relative">
                  <span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full border-2 border-white bg-agri-500 shadow" />
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-bold text-ink">{ORDER_STATUS_LABELS[h.status]}</span>
                    <span className="text-[11px] text-ink-muted">{formatDateTime(h.created_at)}</span>
                  </div>
                  {h.note ? <div className="text-xs text-ink-soft">{h.note}</div> : null}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </Dialog>
  );
}
