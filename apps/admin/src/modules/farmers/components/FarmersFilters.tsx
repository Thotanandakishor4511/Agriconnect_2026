'use client';

import React from 'react';
import type { VillageRow } from '@agriconnect/shared';
import { Button, Field, Select } from '@/components/ui';

export type FarmerActivityFilter = 'all' | 'active_season' | 'idle' | 'never' | 'inactive';

export interface FarmerFilterValues {
  village: string;
  activity: FarmerActivityFilter;
}

/** Village + activity filter bar shown above the farmers table. */
export function FarmersFilters({
  value,
  villages,
  onChange,
  onClear,
}: {
  value: FarmerFilterValues;
  villages: VillageRow[];
  onChange: (next: FarmerFilterValues) => void;
  onClear: () => void;
}) {
  const hasFilters = !!value.village || value.activity !== 'all';

  return (
    <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3">
      <div className="w-52">
        <Field label="Village" className="mb-0">
          <Select value={value.village} onChange={(e) => onChange({ ...value, village: e.target.value })}>
            <option value="">All villages</option>
            {villages.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.taluka})
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="w-52">
        <Field label="Activity" className="mb-0">
          <Select
            value={value.activity}
            onChange={(e) => onChange({ ...value, activity: e.target.value as FarmerActivityFilter })}
          >
            <option value="all">All farmers</option>
            <option value="active_season">Active this season</option>
            <option value="idle">Idle this season</option>
            <option value="never">Never purchased</option>
            <option value="inactive">Inactive accounts</option>
          </Select>
        </Field>
      </div>
      {hasFilters ? (
        <Button variant="ghost" size="sm" onClick={onClear}>
          Clear filters
        </Button>
      ) : null}
    </div>
  );
}
