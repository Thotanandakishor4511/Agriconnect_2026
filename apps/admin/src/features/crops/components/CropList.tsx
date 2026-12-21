'use client';

import React from 'react';
import { ChevronRight, Plus } from 'lucide-react';
import type { CropCalendar } from '@agriconnect/shared';

/** Left sidebar listing every crop with its stage/problem/solution counts. */
export function CropList({
  crops,
  currentCropId,
  onSelect,
  onAdd,
}: {
  crops: CropCalendar[];
  currentCropId: string | null;
  onSelect: (cropId: string) => void;
  onAdd: () => void;
}) {
  return (
    <div className="space-y-2.5">
      {crops.map((crop) => {
        const active = crop.id === currentCropId;
        const problemCount = crop.stages.reduce((s, st) => s + st.problems.length, 0);
        const solutionCount = crop.stages.reduce((s, st) => s + st.problems.reduce((x, p) => x + p.solutions.length, 0), 0);
        return (
          <button
            key={crop.id}
            type="button"
            onClick={() => onSelect(crop.id)}
            className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl border p-2.5 text-left transition-all ${
              active
                ? 'border-agri-500 bg-agri-50 shadow-[0_0_0_3px_rgba(27,127,75,0.10)]'
                : 'border-line bg-white hover:border-agri-200 hover:bg-cream/50'
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={crop.image_url ?? ''} alt="" className="size-14 shrink-0 rounded-xl border border-line object-cover" />
            <div className="min-w-0 flex-1">
              <div className={`truncate text-sm font-extrabold ${active ? 'text-agri-800' : 'text-ink'}`}>{crop.name}</div>
              <div className="mt-0.5 text-[11px] text-ink-muted">
                {crop.stages.length} stage{crop.stages.length === 1 ? '' : 's'} · {problemCount} problem
                {problemCount === 1 ? '' : 's'}
              </div>
              <div className="text-[11px] text-ink-muted">
                {solutionCount} solution{solutionCount === 1 ? '' : 's'}
              </div>
            </div>
            {active ? <ChevronRight className="size-4 shrink-0 text-agri-600" /> : null}
          </button>
        );
      })}
      <button
        type="button"
        onClick={onAdd}
        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-agri-300 bg-agri-50/40 px-3 py-3 text-xs font-bold text-agri-700 transition-colors hover:bg-agri-50"
      >
        <Plus className="size-4" /> Add another crop
      </button>
    </div>
  );
}
