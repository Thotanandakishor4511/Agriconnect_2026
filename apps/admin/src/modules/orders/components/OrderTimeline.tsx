'use client';

import React from 'react';
import { ORDER_STATUS_LABELS, formatDateTime, type OrderStatusHistory } from '@agriconnect/shared';

/** Every status change of an order, newest first. */
export function OrderTimeline({ history }: { history: OrderStatusHistory[] }) {
  return (
    <div>
      <div className="mb-2 text-sm font-bold text-ink">Order timeline</div>
      <ol className="space-y-2.5 border-l-2 border-line pl-4">
        {[...history].reverse().map((h) => (
          <li key={h.id} className="relative">
            <span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full border-2 border-surface bg-agri-500 shadow" />
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13px] font-bold text-ink">{ORDER_STATUS_LABELS[h.status]}</span>
              <span className="text-[11px] text-ink-muted">{formatDateTime(h.created_at)}</span>
            </div>
            {h.note ? <div className="text-xs text-ink-soft">{h.note}</div> : null}
          </li>
        ))}
      </ol>
    </div>
  );
}
