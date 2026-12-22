'use client';

import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Badge, Card, PageHeader } from '@/components/ui';
import { OrderDetailDialog } from './components/OrderDetailDialog';
import { OrdersFilters, type OrderFilterValues } from './components/OrdersFilters';
import { OrdersTable } from './components/OrdersTable';
import { useAdminOrders } from './hooks/useAdminOrders';

const INITIAL_FILTERS: OrderFilterValues = { status: '', source: '', payment: '' };

/** Orders screen: filter bar + table + details dialog. */
export function OrdersPage() {
  return (
    <React.Suspense fallback={<div className="skeleton h-72 rounded-2xl" />}>
      <OrdersContent />
    </React.Suspense>
  );
}

function OrdersContent() {
  const searchParams = useSearchParams();
  const [filters, setFilters] = useState<OrderFilterValues>(INITIAL_FILTERS);
  const [openId, setOpenId] = useState<string | null>(searchParams.get('order'));
  const orders = useAdminOrders();

  const filtered = useMemo(() => {
    return (orders.data ?? []).filter((o) => {
      if (filters.status && o.status !== filters.status) return false;
      if (filters.source && o.source !== filters.source) return false;
      if (filters.payment && o.payment_status !== filters.payment) return false;
      return true;
    });
  }, [orders.data, filters]);

  const hasFilters = !!(filters.status || filters.source || filters.payment);
  const error = orders.isError ? (orders.error instanceof Error ? orders.error.message : 'Could not load orders') : null;

  return (
    <div>
      <PageHeader
        title="Orders"
        description="Every order from farmers, Channel Partners and agronomists. Click a row to update status, collect COD and view the timeline."
        actions={
          <Badge tone="info">
            {filtered.length} of {orders.data?.length ?? 0} orders
          </Badge>
        }
      />

      <Card>
        <OrdersFilters value={filters} onChange={setFilters} onClear={() => setFilters(INITIAL_FILTERS)} />
        <OrdersTable
          orders={filtered}
          loading={orders.isLoading}
          error={error}
          hasFilters={hasFilters}
          onRetry={() => void orders.refetch()}
          onManage={setOpenId}
        />
      </Card>

      <OrderDetailDialog orderId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}
