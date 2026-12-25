'use client';

import React from 'react';
import { formatCurrency, formatDate, type OrderWithRelations } from '@agriconnect/shared';
import { OrderStatusPill } from '@/components/badges';

/** Last few orders of a farmer shown inside the farmer detail dialog. */
export function FarmerRecentOrders({ orders }: { orders: OrderWithRelations[] }) {
  return (
    <div>
      <div className="mb-2 text-sm font-bold text-ink">Recent orders</div>
      {orders.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-3 py-3 text-xs text-ink-muted">
          This farmer has not placed any orders yet.
        </p>
      ) : (
        <div className="space-y-2">
          {orders.slice(0, 6).map((o) => (
            <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2.5">
              <div>
                <div className="text-[13px] font-bold text-ink">{o.order_no}</div>
                <div className="text-[11px] text-ink-muted">
                  {formatDate(o.created_at, false)} · {o.items.length} item{o.items.length === 1 ? '' : 's'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-extrabold tabular-nums text-ink">{formatCurrency(o.total)}</span>
                <OrderStatusPill status={o.status} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
