'use client';

import React, { useMemo } from 'react';
import { currentSeasonLabel, formatCurrency, type FarmerListItem } from '@agriconnect/shared';
import { StatCard } from '@/components/ui';

/** Summary cards above the farmers table (totals, season activity, lifetime spend). */
export function FarmerStats({ farmers }: { farmers: FarmerListItem[] }) {
  const stats = useMemo(() => {
    const active = farmers.filter((f) => f.is_active && f.profile.is_active);
    return {
      total: farmers.length,
      activeSeason: active.filter((f) => f.ordered_this_season).length,
      idle: active.filter((f) => !f.ordered_this_season && f.total_orders > 0).length,
      never: farmers.filter((f) => f.total_orders === 0).length,
      inactive: farmers.filter((f) => !(f.is_active && f.profile.is_active)).length,
      revenue: farmers.reduce((s, f) => s + f.total_spent, 0),
    };
  }, [farmers]);

  return (
    <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <StatCard label="Total farmers" value={stats.total} hint={`${stats.inactive} inactive accounts`} tone="green" />
      <StatCard label="Active this season" value={stats.activeSeason} hint={currentSeasonLabel()} tone="blue" />
      <StatCard label="Idle this season" value={stats.idle} hint="Ordered before, not this season" tone="amber" />
      <StatCard label="Never purchased" value={stats.never} hint="No orders yet — follow up" tone="red" />
      <StatCard label="Lifetime farmer spend" value={formatCurrency(stats.revenue)} hint="Across all orders" tone="purple" />
    </div>
  );
}
