'use client';

import React from 'react';
import { toast } from 'sonner';
import { Power } from 'lucide-react';
import { formatCurrency, formatDate } from '@agriconnect/shared';
import { Badge, Button, Dialog } from '@/components/ui';
import { useAdminFarmerDetail, useSetFarmerActive } from '../hooks/useAdminFarmers';
import { FarmerCropsPanel } from './FarmerCropsPanel';
import { FarmerRecentOrders } from './FarmerRecentOrders';

/** Modal with one farmer's contact details, mapping/spend, crops and recent orders. */
export function FarmerDetailDialog({ farmerId, onClose }: { farmerId: string | null; onClose: () => void }) {
  const detail = useAdminFarmerDetail(farmerId);
  const setActive = useSetFarmerActive();
  const f = detail.data ?? null;
  const active = f ? f.is_active && f.profile.is_active : false;

  /** Activates or deactivates the farmer shown in the dialog. */
  const toggleActive = async () => {
    if (!f) return;
    const next = !(f.is_active && f.profile.is_active);
    try {
      await setActive.mutateAsync({ farmerId: f.id, isActive: next });
      toast.success(next ? 'Farmer activated' : 'Farmer deactivated');
    } catch {
      // Error toast is shown by useSetFarmerActive.
    }
  };

  return (
    <Dialog
      open={!!farmerId}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={f ? f.profile.full_name : 'Farmer profile'}
      description={f ? `${f.village?.name ?? '—'} · +91 ${f.profile.phone}` : 'Loading farmer…'}
      size="xl"
      footer={
        f ? (
          <>
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button
              variant={active ? 'dangerOutline' : 'secondary'}
              loading={setActive.isPending}
              onClick={() => void toggleActive()}
            >
              <Power className="size-4" /> {active ? 'Deactivate farmer' : 'Activate farmer'}
            </Button>
          </>
        ) : undefined
      }
    >
      {detail.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-14" />
          ))}
        </div>
      ) : detail.isError || !f ? (
        <p className="py-8 text-center text-sm text-ink-muted">Farmer not found.</p>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={active ? 'success' : 'danger'} dot>
              {active ? 'Active account' : 'Inactive account'}
            </Badge>
            <Badge tone={f.ordered_this_season ? 'success' : f.total_orders > 0 ? 'warning' : 'danger'}>
              {f.ordered_this_season ? 'Ordered this season' : f.total_orders > 0 ? 'Idle this season' : 'Never purchased'}
            </Badge>
            <Badge tone="neutral">Registered {formatDate(f.created_at)}</Badge>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line p-3.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">Contact & farm</div>
              <dl className="mt-2 space-y-1.5 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Phone</dt>
                  <dd className="font-semibold text-ink">+91 {f.profile.phone}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Email</dt>
                  <dd className="truncate font-semibold text-ink">{f.profile.email ?? '—'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Village</dt>
                  <dd className="font-semibold text-ink">{f.village ? `${f.village.name}, ${f.village.taluka}` : '—'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">District / state</dt>
                  <dd className="font-semibold text-ink">{f.village ? `${f.village.district}, ${f.village.state}` : '—'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Pincode</dt>
                  <dd className="font-semibold text-ink">{f.pincode ?? f.village?.pincode ?? '—'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Address</dt>
                  <dd className="max-w-[62%] text-right font-semibold text-ink">{f.address ?? '—'}</dd>
                </div>
              </dl>
            </div>
            <div className="rounded-xl border border-line p-3.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">Mapping & spend</div>
              <dl className="mt-2 space-y-1.5 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Channel partner</dt>
                  <dd className="font-semibold text-ink">{f.channel_partner?.full_name ?? 'Not assigned'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Agronomist</dt>
                  <dd className="font-semibold text-ink">{f.agronomist?.full_name ?? 'Not assigned'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Total orders</dt>
                  <dd className="font-semibold text-ink">{f.total_orders}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Total spent</dt>
                  <dd className="font-semibold text-ink">{formatCurrency(f.total_spent)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Last order</dt>
                  <dd className="font-semibold text-ink">{f.last_order_at ? formatDate(f.last_order_at) : 'Never'}</dd>
                </div>
              </dl>
            </div>
          </div>

          <FarmerCropsPanel farmer={f} />

          <FarmerRecentOrders orders={f.recent_orders} />
        </div>
      )}
    </Dialog>
  );
}
