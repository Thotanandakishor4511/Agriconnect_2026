'use client';

import React, { useMemo } from 'react';
import { ClipboardList, Layers, ShieldAlert, Sprout } from 'lucide-react';
import type { CropCalendar } from '@agriconnect/shared';
import { StatCard } from '@/components/ui';

/** Summary cards above the crop calendar (crops, stages, problems, linked solutions). */
export function CropsStats({ crops }: { crops: CropCalendar[] }) {
  const stats = useMemo(() => {
    const stages = crops.reduce((s, c) => s + c.stages.length, 0);
    const problems = crops.reduce((s, c) => s + c.stages.reduce((x, st) => x + st.problems.length, 0), 0);
    const solutions = crops.reduce(
      (s, c) => s + c.stages.reduce((x, st) => x + st.problems.reduce((y, p) => y + p.solutions.length, 0), 0),
      0,
    );
    const linked = crops.reduce(
      (s, c) =>
        s +
        c.stages.reduce(
          (x, st) => x + st.problems.reduce((y, p) => y + p.solutions.filter((sol) => sol.product).length, 0),
          0,
        ),
      0,
    );
    return { stages, problems, solutions, linked };
  }, [crops]);

  return (
    <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Crops" value={crops.length} hint="Cotton, Tomato, Wheat and more" icon={<Sprout className="size-4" />} tone="green" />
      <StatCard label="Growth stages" value={stats.stages} hint="Ordered from sowing to harvest" icon={<Layers className="size-4" />} tone="blue" />
      <StatCard label="Problems covered" value={stats.problems} hint="Pests, diseases and deficiencies" icon={<ShieldAlert className="size-4" />} tone="amber" />
      <StatCard
        label="Product recommendations"
        value={`${stats.linked} / ${stats.solutions}`}
        hint="Solutions linked to a sellable product"
        icon={<ClipboardList className="size-4" />}
        tone="purple"
      />
    </div>
  );
}
