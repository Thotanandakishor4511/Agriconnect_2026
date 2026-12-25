'use client';

import React from 'react';
import { ChevronDown, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import type { CropCalendarStage } from '@agriconnect/shared';
import { Badge, Button, Card } from '@/components/ui';
import { ProblemCard } from './ProblemCard';
import type { ProblemWithSolutions, SolutionWithProduct } from './types';

/** One growth stage card on the crop timeline: header, problems and inline actions. */
export function StageCard({
  stage,
  index,
  open,
  onToggle,
  onAddProblem,
  onEditStage,
  onDeleteStage,
  onEditProblem,
  onDeleteProblem,
  onAddSolution,
  onEditSolution,
  onDeleteSolution,
}: {
  stage: CropCalendarStage;
  index: number;
  open: boolean;
  onToggle: () => void;
  onAddProblem: () => void;
  onEditStage: () => void;
  onDeleteStage: () => void;
  onEditProblem: (problem: ProblemWithSolutions) => void;
  onDeleteProblem: (problem: ProblemWithSolutions) => void;
  onAddSolution: (problemId: string) => void;
  onEditSolution: (problemId: string, solution: SolutionWithProduct) => void;
  onDeleteSolution: (problemName: string, solution: SolutionWithProduct) => void;
}) {
  return (
    <div className="relative">
      <span className="absolute -left-5 top-5 flex size-[19px] items-center justify-center rounded-full border-[3px] border-cream bg-agri-600 text-[9px] font-extrabold text-white shadow-sm">
        {index + 1}
      </span>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <button
            type="button"
            onClick={onToggle}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
            aria-expanded={open}
          >
            {open ? (
              <ChevronDown className="size-4 shrink-0 text-ink-muted" />
            ) : (
              <ChevronRight className="size-4 shrink-0 text-ink-muted" />
            )}
            <span className="truncate text-[15px] font-bold text-ink">{stage.name}</span>
            <Badge tone="neutral">Stage {stage.order_index}</Badge>
            <Badge tone={stage.problems.length ? 'info' : 'neutral'}>
              {stage.problems.length} problem{stage.problems.length === 1 ? '' : 's'}
            </Badge>
          </button>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="secondary" size="sm" onClick={onAddProblem}>
              <Plus className="size-3.5" /> Add problem
            </Button>
            <Button variant="outline" size="sm" onClick={onEditStage}>
              <Pencil className="size-3.5" />
            </Button>
            <Button variant="dangerOutline" size="sm" onClick={onDeleteStage}>
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        </div>

        {open ? (
          <div className="space-y-3 border-t border-line bg-cream/40 p-4">
            {stage.problems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-surface px-4 py-5 text-center">
                <p className="text-xs text-ink-muted">No problems mapped to this stage yet.</p>
                <Button variant="secondary" size="sm" className="mt-2.5" onClick={onAddProblem}>
                  <Plus className="size-3.5" /> Add the first problem
                </Button>
              </div>
            ) : (
              stage.problems.map((problem) => (
                <ProblemCard
                  key={problem.id}
                  problem={problem}
                  onEdit={() => onEditProblem(problem)}
                  onDelete={() => onDeleteProblem(problem)}
                  onAddSolution={() => onAddSolution(problem.id)}
                  onEditSolution={(solution) => onEditSolution(problem.id, solution)}
                  onDeleteSolution={(solution) => onDeleteSolution(problem.name, solution)}
                />
              ))
            )}
          </div>
        ) : null}
      </Card>
    </div>
  );
}
