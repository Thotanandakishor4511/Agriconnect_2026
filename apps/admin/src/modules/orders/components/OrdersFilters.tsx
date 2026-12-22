'use client';

import React from 'react';
import { Filter, RotateCcw } from 'lucide-react';
import {
  ORDER_SOURCES,
  ORDER_SOURCE_LABELS,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
} from '@agriconnect/shared';
import { Button, Field, Select } from '@/components/ui';

export interface OrderFilterValues {
  status: string;
  source: string;
  payment: string;
}

export function OrdersFilters({
  value,
  onChange,
  onClear,
}: {
  value: OrderFilterValues;
  onChange: (next: OrderFilterValues) => void;
  onClear: () => void;
}) {
  const hasFilters = !!(value.status || value.source || value.payment);

  return (
    <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3">
      <div className="w-44">
        <Field label="Status" className="mb-0">
          <Select value={value.status} onChange={(e) => onChange({ ...value, status: e.target.value })}>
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
          <Select value={value.source} onChange={(e) => onChange({ ...value, source: e.target.value })}>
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
          <Select value={value.payment} onChange={(e) => onChange({ ...value, payment: e.target.value })}>
            <option value="">All</option>
            <option value="pending">Pending</option>
            <option value="collected">Collected</option>
          </Select>
        </Field>
      </div>
      {hasFilters ? (
        <Button variant="ghost" size="sm" onClick={onClear}>
          <RotateCcw className="size-3.5" /> Clear filters
        </Button>
      ) : (
        <span className="inline-flex items-center gap-1.5 pb-2.5 text-[11px] font-semibold text-ink-muted">
          <Filter className="size-3.5" /> Use the search box to find an order no, farmer or village
        </span>
      )}
    </div>
  );
}
