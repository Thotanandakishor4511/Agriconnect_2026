'use client';

import React from 'react';
import { formatCurrency, type OrderWithRelations } from '@agriconnect/shared';

/** Order line items table and the bill summary next to it. */
export function OrderBill({ order }: { order: OrderWithRelations }) {
  return (
    <>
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
    </>
  );
}
