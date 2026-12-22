'use client';

import React from 'react';
import { Pencil, Plus, Sprout } from 'lucide-react';
import type { CropCalendar } from '@agriconnect/shared';
import { Button, Card } from '@/components/ui';

/** Cover banner for the selected crop with edit-crop and add-stage actions. */
export function CropBanner({
  crop,
  onEdit,
  onAddStage,
}: {
  crop: CropCalendar;
  onEdit: () => void;
  onAddStage: () => void;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="relative h-36 sm:h-44">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={crop.image_url ?? ''} alt="" className="size-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-3 p-4">
          <div>
            <div className="flex items-center gap-2">
              <Sprout className="size-5 text-lime-300" />
              <h2 className="text-xl font-extrabold text-white">{crop.name}</h2>
            </div>
            <p className="mt-0.5 text-xs font-medium text-white/80">
              {crop.stages.length} growth stage{crop.stages.length === 1 ? '' : 's'} ·{' '}
              {crop.stages.reduce((s, st) => s + st.problems.length, 0)} problems mapped
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={onEdit}>
              <Pencil className="size-3.5" /> Edit crop
            </Button>
            <Button size="sm" onClick={onAddStage}>
              <Plus className="size-3.5" /> Add stage
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
