'use client';

import React from 'react';
import type { Brand, Category } from '@agriconnect/shared';
import { Button, Field, Select } from '@/components/ui';

export interface ProductFilterValues {
  category: string;
  brand: string;
}

/** Category + brand filter bar shown above the products table. */
export function ProductsFilters({
  value,
  categories,
  brands,
  onChange,
}: {
  value: ProductFilterValues;
  categories: Category[];
  brands: Brand[];
  onChange: (next: ProductFilterValues) => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3">
      <div className="w-52">
        <Field label="Category" className="mb-0">
          <Select value={value.category} onChange={(e) => onChange({ ...value, category: e.target.value })}>
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="w-48">
        <Field label="Brand" className="mb-0">
          <Select value={value.brand} onChange={(e) => onChange({ ...value, brand: e.target.value })}>
            <option value="">All brands</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {value.category || value.brand ? (
        <Button variant="ghost" size="sm" onClick={() => onChange({ category: '', brand: '' })}>
          Clear filters
        </Button>
      ) : null}
    </div>
  );
}
