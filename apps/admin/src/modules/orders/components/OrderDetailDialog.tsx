'use client';

import React from 'react';
import {
  ORDER_SOURCE_LABELS,
  formatCurrency,
  formatDateTime,
} from '@agriconnect/shared';
import { Badge, Button, Dialog, EmptyState } from '@/components/ui';
import { OrderStatusPill, PaymentPill, SourcePill } from '@/components/badges';
import { useAdminOrder } from '../hooks/useAdminOrders';
import { OrderBill } from './OrderBill';
import { OrderStatusActions } from './OrderStatusActions';
import { OrderTimeline } from './OrderTimeline';

/** Modal with one order's details, status actions, bill and timeline. */
export function OrderDetailDialog({ orderId, onClose }: { orderId: string | null; onClose: () => void }) {
  const detail = useAdminOrder(orderId);
  const order = detail.data ?? null;

  return (
    <Dialog
      open={!!orderId}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={order ? `Order ${order.order_no}` : 'Order details'}
      description={order ? `Placed ${formatDateTime(order.created_at)} · ${ORDER_SOURCE_LABELS[order.source]} order` : 'Loading order…'}
      size="xl"
      footer={
        order ? (
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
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
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] font-semibold text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
              This order was delivered with cash pending. Collect {formatCurrency(order.total)} from the farmer and confirm payment — commission is already generated on delivery.
            </div>
          ) : null}

          <OrderStatusActions key={order.id} order={order} />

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

          <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
            <OrderBill order={order} />
          </div>

          <OrderTimeline history={order.history} />
        </div>
      )}
    </Dialog>
  );
}
