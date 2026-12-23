'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Layers, Plus, Sprout } from 'lucide-react';
import type { CropCalendar, CropCalendarStage, CropProblem, CropSolution } from '@agriconnect/shared';
import { Button, Card, Dialog, EmptyState, PageHeader } from '@/components/ui';
import { CropBanner } from './components/CropBanner';
import { CropDialog } from './components/CropDialog';
import { CropList } from './components/CropList';
import { CropsStats } from './components/CropsStats';
import { ProblemDialog } from './components/ProblemDialog';
import { SolutionDialog } from './components/SolutionDialog';
import { StageCard } from './components/StageCard';
import { StageDialog } from './components/StageDialog';
import type { ProblemWithSolutions, SolutionWithProduct } from './components/types';
import {
  useAdminCropProducts,
  useCropCalendars,
  useDeleteCropProblem,
  useDeleteCropSolution,
  useDeleteCropStage,
  useRefreshCropQueries,
} from './hooks/useAdminCrops';

/** Crop calendar screen: crop list, stage timeline (problems + solutions) and add/edit dialogs. */
export function CropsPage() {
  const refresh = useRefreshCropQueries();
  const [selectedCropId, setSelectedCropId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [cropDialog, setCropDialog] = useState<{ open: boolean; crop?: CropCalendar }>({ open: false });
  const [stageDialog, setStageDialog] = useState<{ open: boolean; cropId: string; stage?: CropCalendarStage } | null>(null);
  const [problemDialog, setProblemDialog] = useState<{ open: boolean; stageId: string; problem?: CropProblem } | null>(null);
  const [solutionDialog, setSolutionDialog] = useState<{ open: boolean; problemId: string; solution?: CropSolution } | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; message: string; action: () => Promise<void> } | null>(null);
  const [busy, setBusy] = useState(false);

  const calendars = useCropCalendars();
  const products = useAdminCropProducts();
  const deleteStage = useDeleteCropStage();
  const deleteProblem = useDeleteCropProblem();
  const deleteSolution = useDeleteCropSolution();

  const all = calendars.data ?? [];
  const selected = all.find((c) => c.id === selectedCropId) ?? all[0] ?? null;
  const currentCropId = selected?.id ?? null;

  const productList = products.data ?? [];
  const productById = useMemo(() => new Map(productList.map((p) => [p.id, p])), [productList]);

  /** Opens the delete confirmation dialog for any calendar item. */
  const askDelete = useCallback((title: string, message: string, action: () => Promise<void>) => {
    setConfirm({ title, message, action });
  }, []);

  /** Runs the confirmed delete action, closes the dialog and refreshes the calendar. */
  const runConfirm = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      await confirm.action();
      setConfirm(null);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not complete the action');
    } finally {
      setBusy(false);
    }
  };

  /** Returns whether a stage is expanded (defaults to open). */
  const isExpanded = (stageId: string) => expanded[stageId] ?? true;

  /** Toggles a stage open/closed in the timeline. */
  const toggleStage = (stageId: string) => setExpanded((prev) => ({ ...prev, [stageId]: !(prev[stageId] ?? true) }));

  /** Asks for confirmation before deleting a stage and its nested content. */
  const removeStage = (cropName: string, stage: CropCalendarStage) =>
    askDelete(
      'Delete crop stage?',
      `“${stage.name}” in ${cropName} will be removed along with its ${stage.problems.length} problem${stage.problems.length === 1 ? '' : 's'} and their solutions. This does not affect existing orders.`,
      async () => {
        await deleteStage.mutateAsync(stage.id);
        toast.success('Stage deleted');
      },
    );

  /** Asks for confirmation before deleting a problem and its solutions. */
  const removeProblem = (stageName: string, problem: ProblemWithSolutions) =>
    askDelete(
      'Delete problem?',
      `“${problem.name}” under ${stageName} will be removed along with ${problem.solutions.length} recommended solution${problem.solutions.length === 1 ? '' : 's'}.`,
      async () => {
        await deleteProblem.mutateAsync(problem.id);
        toast.success('Problem deleted');
      },
    );

  /** Asks for confirmation before unlinking a recommended solution from a problem. */
  const removeSolution = (problemName: string, solution: SolutionWithProduct) =>
    askDelete(
      'Remove recommended solution?',
      `This ${solution.product ? solution.product.name : 'product recommendation'} for “${problemName}” will no longer be suggested to farmers.`,
      async () => {
        await deleteSolution.mutateAsync(solution.id);
        toast.success('Solution removed');
      },
    );

  return (
    <div>
      <PageHeader
        title="Crop calendar"
        description="Crop → stage → problem → solution → product. This content powers the Agri Connect mobile app's crop calendar and one-tap add-to-cart recommendations."
        actions={
          <Button onClick={() => setCropDialog({ open: true })}>
            <Plus className="size-4" /> Add crop
          </Button>
        }
      />

      <CropsStats crops={all} />

      {calendars.isLoading ? (
        <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
          <div className="skeleton h-72" />
          <div className="skeleton h-96" />
        </div>
      ) : calendars.isError ? (
        <Card className="p-8">
          <EmptyState
            icon={<Sprout className="size-5" />}
            title="Could not load crop calendars"
            message={calendars.error instanceof Error ? calendars.error.message : 'Something went wrong.'}
            action={
              <Button variant="outline" onClick={() => void calendars.refetch()}>
                Try again
              </Button>
            }
          />
        </Card>
      ) : all.length === 0 ? (
        <Card className="p-8">
          <EmptyState
            icon={<Sprout className="size-5" />}
            title="No crops yet"
            message="Add a crop to start building stages, problems and product recommendations."
            action={
              <Button onClick={() => setCropDialog({ open: true })}>
                <Plus className="size-4" /> Add crop
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[300px_1fr]">
          <CropList
            crops={all}
            currentCropId={currentCropId}
            onSelect={setSelectedCropId}
            onAdd={() => setCropDialog({ open: true })}
          />

          {selected ? (
            <div className="min-w-0 space-y-4">
              <CropBanner
                crop={selected}
                onEdit={() => setCropDialog({ open: true, crop: selected })}
                onAddStage={() => setStageDialog({ open: true, cropId: selected.id })}
              />

              {selected.stages.length === 0 ? (
                <Card className="p-8">
                  <EmptyState
                    icon={<Layers className="size-5" />}
                    title={`No stages for ${selected.name} yet`}
                    message="Start with the first growth stage (e.g. Sowing / Germination). Then attach problems and product solutions."
                    action={
                      <Button onClick={() => setStageDialog({ open: true, cropId: selected.id })}>
                        <Plus className="size-4" /> Add first stage
                      </Button>
                    }
                  />
                </Card>
              ) : (
                <div className="relative space-y-3 pl-5">
                  <div className="absolute bottom-4 left-[9px] top-4 w-0.5 rounded-full bg-agri-100" aria-hidden />
                  {selected.stages.map((stage, stageIndex) => (
                    <StageCard
                      key={stage.id}
                      stage={stage}
                      index={stageIndex}
                      open={isExpanded(stage.id)}
                      onToggle={() => toggleStage(stage.id)}
                      onAddProblem={() => setProblemDialog({ open: true, stageId: stage.id })}
                      onEditStage={() => setStageDialog({ open: true, cropId: selected.id, stage })}
                      onDeleteStage={() => removeStage(selected.name, stage)}
                      onEditProblem={(problem) => setProblemDialog({ open: true, stageId: stage.id, problem })}
                      onDeleteProblem={(problem) => removeProblem(stage.name, problem)}
                      onAddSolution={(problemId) => setSolutionDialog({ open: true, problemId })}
                      onEditSolution={(problemId, solution) => setSolutionDialog({ open: true, problemId, solution })}
                      onDeleteSolution={removeSolution}
                    />
                  ))}
                  <div className="pt-1">
                    <Button variant="outline" size="sm" onClick={() => setStageDialog({ open: true, cropId: selected.id })}>
                      <Plus className="size-3.5" /> Add stage
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}

      <CropDialog
        key={cropDialog.crop?.id ?? (cropDialog.open ? 'new-crop' : 'closed-crop')}
        open={cropDialog.open}
        crop={cropDialog.crop}
        onClose={() => setCropDialog({ open: false })}
        onSaved={(saved) => {
          setCropDialog({ open: false });
          if (!cropDialog.crop) setSelectedCropId(saved.id);
          void refresh();
        }}
      />

      <StageDialog
        key={stageDialog?.stage?.id ?? (stageDialog ? `new-stage-${stageDialog.cropId}` : 'closed-stage')}
        dialog={stageDialog}
        cropName={selected?.name ?? ''}
        nextOrder={(selected?.stages.reduce((m, s) => Math.max(m, s.order_index), 0) ?? 0) + 1}
        onClose={() => setStageDialog(null)}
        onSaved={() => {
          setStageDialog(null);
          void refresh();
        }}
      />

      <ProblemDialog
        key={problemDialog?.problem?.id ?? (problemDialog ? `new-problem-${problemDialog.stageId}` : 'closed-problem')}
        dialog={problemDialog}
        onClose={() => setProblemDialog(null)}
        onSaved={() => {
          setProblemDialog(null);
          void refresh();
        }}
      />

      <SolutionDialog
        key={solutionDialog?.solution?.id ?? (solutionDialog ? `new-solution-${solutionDialog.problemId}` : 'closed-solution')}
        dialog={solutionDialog}
        products={productList}
        productById={productById}
        onClose={() => setSolutionDialog(null)}
        onSaved={() => {
          setSolutionDialog(null);
          void refresh();
        }}
      />

      <Dialog
        open={!!confirm}
        onOpenChange={(o) => {
          if (!o) setConfirm(null);
        }}
        title={confirm?.title ?? ''}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button variant="destructive" loading={busy} onClick={() => void runConfirm()}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-ink-soft">{confirm?.message}</p>
      </Dialog>
    </div>
  );
}
