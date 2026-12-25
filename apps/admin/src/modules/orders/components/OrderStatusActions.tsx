'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { Ban, CheckCircle2 } from 'lucide-react';
import {
  ORDER_STATUS_LABELS,
  ORDER_TRANSITIONS,
  type OrderStatus,
  type OrderWithRelations,
} from '@agriconnect/shared';
import { Button, Field, Input, Textarea } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useUpdateOrderStatus } from '../hooks/useAdminOrders';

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

/** Status transition buttons, timeline note and cancel/reject forms for one order. */
export function OrderStatusActions({ order }: { order: OrderWithRelations }) {
  const profile = useAuth((s) => s.profile);
  const updateStatus = useUpdateOrderStatus();
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [cancelMode, setCancelMode] = useState<null | 'cancelled' | 'rejected'>(null);

  const busy = updateStatus.isPending ? updateStatus.variables?.status ?? null : null;

  const move = async (next: OrderStatus, withNote?: string) => {
    if (!profile) return;
    try {
      await updateStatus.mutateAsync({
        orderId: order.id,
        status: next,
        note: withNote?.trim() || undefined,
        actor: profile,
        paymentCollected: next === 'payment_confirmed' || next === 'delivered',
      });
      setNote('');
      setReason('');
      setCancelMode(null);
    } catch {
      // The error toast is shown by useUpdateOrderStatus.
    }
  };

  const nextStatuses = (ORDER_TRANSITIONS[order.status] ?? []).filter((s) => s !== 'cancelled' && s !== 'rejected');
  const canCancel = (ORDER_TRANSITIONS[order.status] ?? []).includes('cancelled');
  const canReject = (ORDER_TRANSITIONS[order.status] ?? []).includes('rejected');
  const closed = nextStatuses.length === 0 && !canCancel && !canReject;

  return (
    <div className="rounded-2xl border border-line bg-cream/50 p-4">
      <div className="mb-3 text-sm font-bold text-ink">Manage status</div>
      {closed ? (
        <p className="text-xs text-ink-muted">
          This order is closed ({ORDER_STATUS_LABELS[order.status]}). Stock and commissions have been finalised.
        </p>
      ) : cancelMode ? (
        <div className="space-y-3">
          <div className={`rounded-xl border px-3 py-2 text-xs font-semibold ${cancelMode === 'rejected' ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300' : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300'}`}>
            {cancelMode === 'rejected' ? 'Rejecting' : 'Cancelling'} this order releases the reserved stock back to available inventory. The farmer is notified.
          </div>
          <Field label="Reason (required, shown in the timeline)" required className="mb-0">
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Farmer requested cancellation / product unavailable" />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button
              variant={cancelMode === 'rejected' ? 'destructive' : 'dangerOutline'}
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
  );
}
