'use client';

import React from 'react';
import { Pencil, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui';
import { SolutionCard } from './SolutionCard';
import type { ProblemWithSolutions, SolutionWithProduct } from './types';

/** One problem card under a stage: description, actions and its recommended solutions. */
export function ProblemCard({
  problem,
  onEdit,
  onDelete,
  onAddSolution,
  onEditSolution,
  onDeleteSolution,
}: {
  problem: ProblemWithSolutions;
  onEdit: () => void;
  onDelete: () => void;
  onAddSolution: () => void;
  onEditSolution: (solution: SolutionWithProduct) => void;
  onDeleteSolution: (solution: SolutionWithProduct) => void;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface">
      <div className="flex flex-wrap items-start justify-between gap-2 px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <ShieldAlert className="size-4 shrink-0 text-amber-600" />
            <span className="text-sm font-bold text-ink">{problem.name}</span>
          </div>
          {problem.description ? (
            <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-ink-muted">{problem.description}</p>
          ) : (
            <p className="mt-1 text-xs italic text-ink-muted">No description added.</p>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="sm" onClick={onEdit}>
            <Pencil className="size-3.5" />
          </Button>
          <Button variant="dangerOutline" size="sm" onClick={onDelete}>
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>

      <div className="space-y-2 border-t border-line px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
            Recommended solutions ({problem.solutions.length})
          </span>
          <Button variant="ghost" size="sm" onClick={onAddSolution}>
            <Plus className="size-3.5" /> Add solution
          </Button>
        </div>
        {problem.solutions.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line px-3 py-2.5 text-[11.5px] text-ink-muted">
            No solution yet. Link a product with a per-acre dose so farmers can add it straight to their cart.
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {problem.solutions.map((sol) => (
              <SolutionCard
                key={sol.id}
                solution={sol}
                onEdit={() => onEditSolution(sol)}
                onDelete={() => onDeleteSolution(sol)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
