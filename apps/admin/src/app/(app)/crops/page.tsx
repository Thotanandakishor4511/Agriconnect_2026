'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ChevronDown,
  ChevronRight,
  ClipboardList,
  ImageIcon,
  Layers,
  Pencil,
  Plus,
  ShieldAlert,
  Sprout,
  Trash2,
} from 'lucide-react';
import {
  cropProblemSchema,
  cropSchema,
  cropSolutionSchema,
  cropStageSchema,
  formatCurrency,
  type CropCalendar,
  type CropCalendarStage,
  type CropProblem,
  type CropSolution,
  type ProductListItem,
} from '@agriconnect/shared';
import { api } from '@/lib/api';
import { Badge, Button, Card, Dialog, EmptyState, Field, Input, PageHeader, Select, StatCard, Textarea } from '@/components/ui';

type ProblemWithSolutions = CropCalendarStage['problems'][number];
type SolutionWithProduct = ProblemWithSolutions['solutions'][number];

export default function CropsPage() {
  const queryClient = useQueryClient();
  const [selectedCropId, setSelectedCropId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [cropDialog, setCropDialog] = useState<{ open: boolean; crop?: CropCalendar }>({ open: false });
  const [stageDialog, setStageDialog] = useState<{ open: boolean; cropId: string; stage?: CropCalendarStage } | null>(null);
  const [problemDialog, setProblemDialog] = useState<{ open: boolean; stageId: string; problem?: CropProblem } | null>(null);
  const [solutionDialog, setSolutionDialog] = useState<{ open: boolean; problemId: string; solution?: CropSolution } | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; message: string; action: () => Promise<void> } | null>(null);
  const [busy, setBusy] = useState(false);

  const calendars = useQuery({ queryKey: ['crops', 'calendars'], queryFn: () => api.catalog.getCropCalendars() });
  const products = useQuery({ queryKey: ['products', 'admin'], queryFn: () => api.catalog.listProducts({ includeInactive: true }) });

  const all = calendars.data ?? [];
  const selected = all.find((c) => c.id === selectedCropId) ?? all[0] ?? null;
  const currentCropId = selected?.id ?? null;

  const productList = products.data ?? [];
  const productById = useMemo(() => new Map(productList.map((p) => [p.id, p])), [productList]);

  const stats = useMemo(() => {
    const stages = all.reduce((s, c) => s + c.stages.length, 0);
    const problems = all.reduce((s, c) => s + c.stages.reduce((x, st) => x + st.problems.length, 0), 0);
    const solutions = all.reduce((s, c) => s + c.stages.reduce((x, st) => x + st.problems.reduce((y, p) => y + p.solutions.length, 0), 0), 0);
    const linked = all.reduce(
      (s, c) => s + c.stages.reduce((x, st) => x + st.problems.reduce((y, p) => y + p.solutions.filter((sol) => sol.product).length, 0), 0),
      0,
    );
    return { stages, problems, solutions, linked };
  }, [all]);

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['crops'] }),
      queryClient.invalidateQueries({ queryKey: ['admin'] }),
    ]);
  };

  const isExpanded = (stageId: string) => expanded[stageId] ?? true;
  const toggleStage = (stageId: string) => setExpanded((prev) => ({ ...prev, [stageId]: !(prev[stageId] ?? true) }));

  const askDelete = (title: string, message: string, action: () => Promise<void>) => setConfirm({ title, message, action });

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

  const deleteStage = (cropName: string, stage: CropCalendarStage) =>
    askDelete(
      'Delete crop stage?',
      `“${stage.name}” in ${cropName} will be removed along with its ${stage.problems.length} problem${stage.problems.length === 1 ? '' : 's'} and their solutions. This does not affect existing orders.`,
      async () => {
        await api.admin.deleteCropStage(stage.id);
        toast.success('Stage deleted');
      },
    );

  const deleteProblem = (stageName: string, problem: ProblemWithSolutions) =>
    askDelete(
      'Delete problem?',
      `“${problem.name}” under ${stageName} will be removed along with ${problem.solutions.length} recommended solution${problem.solutions.length === 1 ? '' : 's'}.`,
      async () => {
        await api.admin.deleteCropProblem(problem.id);
        toast.success('Problem deleted');
      },
    );

  const deleteSolution = (problemName: string, solution: SolutionWithProduct) =>
    askDelete(
      'Remove recommended solution?',
      `This ${solution.product ? solution.product.name : 'product recommendation'} for “${problemName}” will no longer be suggested to farmers.`,
      async () => {
        await api.admin.deleteCropSolution(solution.id);
        toast.success('Solution removed');
      },
    );

  return (
    <div>
      <PageHeader
        title="Crop calendar"
        description="Crop → stage → problem → solution → product. This content powers the farmer app's crop calendar and one-tap add-to-cart recommendations."
        actions={
          <Button onClick={() => setCropDialog({ open: true })}>
            <Plus className="size-4" /> Add crop
          </Button>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Crops" value={all.length} hint="Cotton, Tomato, Wheat and more" icon={<Sprout className="size-4" />} tone="green" />
        <StatCard label="Growth stages" value={stats.stages} hint="Ordered from sowing to harvest" icon={<Layers className="size-4" />} tone="blue" />
        <StatCard label="Problems covered" value={stats.problems} hint="Pests, diseases and deficiencies" icon={<ShieldAlert className="size-4" />} tone="amber" />
        <StatCard label="Product recommendations" value={`${stats.linked} / ${stats.solutions}`} hint="Solutions linked to a sellable product" icon={<ClipboardList className="size-4" />} tone="purple" />
      </div>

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
            action={<Button variant="outline" onClick={() => void calendars.refetch()}>Try again</Button>}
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
          <div className="space-y-2.5">
            {all.map((crop) => {
              const active = crop.id === currentCropId;
              const problemCount = crop.stages.reduce((s, st) => s + st.problems.length, 0);
              const solutionCount = crop.stages.reduce((s, st) => s + st.problems.reduce((x, p) => x + p.solutions.length, 0), 0);
              return (
                <button
                  key={crop.id}
                  type="button"
                  onClick={() => setSelectedCropId(crop.id)}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl border p-2.5 text-left transition-all ${
                    active ? 'border-agri-500 bg-agri-50 shadow-[0_0_0_3px_rgba(27,127,75,0.10)]' : 'border-line bg-white hover:border-agri-200 hover:bg-cream/50'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={crop.image_url ?? ''} alt="" className="size-14 shrink-0 rounded-xl border border-line object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className={`truncate text-sm font-extrabold ${active ? 'text-agri-800' : 'text-ink'}`}>{crop.name}</div>
                    <div className="mt-0.5 text-[11px] text-ink-muted">
                      {crop.stages.length} stage{crop.stages.length === 1 ? '' : 's'} · {problemCount} problem{problemCount === 1 ? '' : 's'}
                    </div>
                    <div className="text-[11px] text-ink-muted">{solutionCount} solution{solutionCount === 1 ? '' : 's'}</div>
                  </div>
                  {active ? <ChevronRight className="size-4 shrink-0 text-agri-600" /> : null}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setCropDialog({ open: true })}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-agri-300 bg-agri-50/40 px-3 py-3 text-xs font-bold text-agri-700 transition-colors hover:bg-agri-50"
            >
              <Plus className="size-4" /> Add another crop
            </button>
          </div>

          {selected ? (
            <div className="min-w-0 space-y-4">
              <Card className="overflow-hidden">
                <div className="relative h-36 sm:h-44">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={selected.image_url ?? ''} alt="" className="size-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-3 p-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <Sprout className="size-5 text-lime-300" />
                        <h2 className="text-xl font-extrabold text-white">{selected.name}</h2>
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-white/80">
                        {selected.stages.length} growth stage{selected.stages.length === 1 ? '' : 's'} ·{' '}
                        {selected.stages.reduce((s, st) => s + st.problems.length, 0)} problems mapped
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" onClick={() => setCropDialog({ open: true, crop: selected })}>
                        <Pencil className="size-3.5" /> Edit crop
                      </Button>
                      <Button size="sm" onClick={() => setStageDialog({ open: true, cropId: selected.id })}>
                        <Plus className="size-3.5" /> Add stage
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>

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
                  {selected.stages.map((stage, stageIndex) => {
                    const open = isExpanded(stage.id);
                    return (
                      <div key={stage.id} className="relative">
                        <span className="absolute -left-5 top-5 flex size-[19px] items-center justify-center rounded-full border-[3px] border-cream bg-agri-600 text-[9px] font-extrabold text-white shadow-sm">
                          {stageIndex + 1}
                        </span>
                        <Card>
                          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                            <button
                              type="button"
                              onClick={() => toggleStage(stage.id)}
                              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                              aria-expanded={open}
                            >
                              {open ? <ChevronDown className="size-4 shrink-0 text-ink-muted" /> : <ChevronRight className="size-4 shrink-0 text-ink-muted" />}
                              <span className="truncate text-[15px] font-bold text-ink">{stage.name}</span>
                              <Badge tone="neutral">Stage {stage.order_index}</Badge>
                              <Badge tone={stage.problems.length ? 'info' : 'neutral'}>
                                {stage.problems.length} problem{stage.problems.length === 1 ? '' : 's'}
                              </Badge>
                            </button>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Button variant="secondary" size="sm" onClick={() => setProblemDialog({ open: true, stageId: stage.id })}>
                                <Plus className="size-3.5" /> Add problem
                              </Button>
                              <Button variant="outline" size="sm" onClick={() => setStageDialog({ open: true, cropId: selected.id, stage })}>
                                <Pencil className="size-3.5" />
                              </Button>
                              <Button variant="dangerOutline" size="sm" onClick={() => deleteStage(selected.name, stage)}>
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
                          </div>

                          {open ? (
                            <div className="space-y-3 border-t border-line bg-cream/40 p-4">
                              {stage.problems.length === 0 ? (
                                <div className="rounded-xl border border-dashed border-line bg-white px-4 py-5 text-center">
                                  <p className="text-xs text-ink-muted">No problems mapped to this stage yet.</p>
                                  <Button variant="secondary" size="sm" className="mt-2.5" onClick={() => setProblemDialog({ open: true, stageId: stage.id })}>
                                    <Plus className="size-3.5" /> Add the first problem
                                  </Button>
                                </div>
                              ) : (
                                stage.problems.map((problem) => (
                                  <div key={problem.id} className="rounded-xl border border-line bg-white">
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
                                        <Button variant="outline" size="sm" onClick={() => setProblemDialog({ open: true, stageId: stage.id, problem })}>
                                          <Pencil className="size-3.5" />
                                        </Button>
                                        <Button variant="dangerOutline" size="sm" onClick={() => deleteProblem(stage.name, problem)}>
                                          <Trash2 className="size-3.5" />
                                        </Button>
                                      </div>
                                    </div>

                                    <div className="space-y-2 border-t border-line px-4 py-3">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                                          Recommended solutions ({problem.solutions.length})
                                        </span>
                                        <Button variant="ghost" size="sm" onClick={() => setSolutionDialog({ open: true, problemId: problem.id })}>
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
                                            <div
                                              key={sol.id}
                                              className={`flex items-start gap-2.5 rounded-xl border p-2.5 ${
                                                sol.product ? 'border-agri-200 bg-agri-50/50' : 'border-dashed border-line bg-cream/50'
                                              }`}
                                            >
                                              {/* eslint-disable-next-line @next/next/no-img-element */}
                                              <img
                                                src={sol.product?.image_url ?? ''}
                                                alt=""
                                                className="size-11 shrink-0 rounded-lg border border-line bg-white object-cover"
                                              />
                                              <div className="min-w-0 flex-1">
                                                {sol.product ? (
                                                  <>
                                                    <div className="truncate text-xs font-extrabold text-ink">{sol.product.name}</div>
                                                    <div className="text-[11px] text-ink-muted">
                                                      {formatCurrency(sol.product.price)} · {sol.product.pack_size}
                                                      {!sol.product.in_stock ? ' · out of stock' : ''}
                                                    </div>
                                                  </>
                                                ) : (
                                                  <div className="text-xs font-bold text-ink-soft">General advice (no product linked)</div>
                                                )}
                                                <div className="mt-1 inline-flex rounded-md bg-white px-1.5 py-0.5 text-[10.5px] font-bold text-agri-700 ring-1 ring-agri-200">
                                                  Dose: {sol.per_acre_dose} / acre
                                                </div>
                                                {sol.note ? <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">{sol.note}</p> : null}
                                              </div>
                                              <div className="flex shrink-0 flex-col gap-1">
                                                <Button variant="outline" size="iconSm" onClick={() => setSolutionDialog({ open: true, problemId: problem.id, solution: sol })} aria-label="Edit solution">
                                                  <Pencil className="size-3" />
                                                </Button>
                                                <Button variant="dangerOutline" size="iconSm" onClick={() => deleteSolution(problem.name, sol)} aria-label="Remove solution">
                                                  <Trash2 className="size-3" />
                                                </Button>
                                              </div>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          ) : null}
                        </Card>
                      </div>
                    );
                  })}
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

/* ─────────────────────────── Crop dialog ─────────────────────────── */

function CropDialog({
  open,
  crop,
  onClose,
  onSaved,
}: {
  open: boolean;
  crop?: CropCalendar;
  onClose: () => void;
  onSaved: (crop: CropCalendar) => void;
}) {
  const [name, setName] = useState(crop?.name ?? '');
  const [imageUrl, setImageUrl] = useState(crop?.image_url ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const parsed = cropSchema.safeParse({ name, image_url: imageUrl });
    if (!parsed.success) {
      const map: Record<string, string> = {};
      for (const issue of parsed.error.issues) map[String(issue.path[0])] = issue.message;
      setErrors(map);
      return;
    }
    setErrors({});
    setBanner(null);
    setBusy(true);
    try {
      const saved = await api.admin.saveCrop({ id: crop?.id, name: parsed.data.name, image_url: parsed.data.image_url ?? '' });
      toast.success(crop ? `${saved.name} updated` : `${saved.name} added to the crop calendar`);
      onSaved(saved as CropCalendar);
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not save the crop');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={crop ? `Edit ${crop.name}` : 'Add crop'}
      description="Crops appear as cards in the farmer app's crop calendar."
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            {crop ? 'Save changes' : 'Add crop'}
          </Button>
        </>
      }
    >
      {banner ? <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-700">{banner}</div> : null}
      <div className="grid gap-x-4 sm:grid-cols-[1fr_140px]">
        <Field label="Crop name" required error={errors.name}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sugarcane, Onion, Soybean" error={errors.name} autoFocus />
        </Field>
        <div>
          <div className="mb-1.5 text-xs font-semibold text-ink-soft">Preview</div>
          <div className="flex h-[42px] items-center justify-center overflow-hidden rounded-xl border border-line bg-cream-dark">
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageUrl} alt="" className="size-full object-cover" />
            ) : (
              <ImageIcon className="size-4 text-ink-muted" />
            )}
          </div>
        </div>
      </div>
      <Field label="Cover image URL" error={errors.image_url} hint="Optional — a default farm image is used when left blank.">
        <Input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://images.unsplash.com/photo-…" error={errors.image_url} />
      </Field>
    </Dialog>
  );
}

/* ─────────────────────────── Stage dialog ─────────────────────────── */

function StageDialog({
  dialog,
  cropName,
  nextOrder,
  onClose,
  onSaved,
}: {
  dialog: { open: boolean; cropId: string; stage?: CropCalendarStage } | null;
  cropName: string;
  nextOrder: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const stage = dialog?.stage;
  const [name, setName] = useState(stage?.name ?? '');
  const [orderIndex, setOrderIndex] = useState(String(stage?.order_index ?? nextOrder));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!dialog) return null;

  const submit = async () => {
    const parsed = cropStageSchema.safeParse({ crop_id: dialog.cropId, name, order_index: Number(orderIndex) });
    if (!parsed.success) {
      const map: Record<string, string> = {};
      for (const issue of parsed.error.issues) map[String(issue.path[0])] = issue.message;
      setErrors(map);
      return;
    }
    setErrors({});
    setBanner(null);
    setBusy(true);
    try {
      await api.admin.saveCropStage({
        id: stage?.id,
        crop_id: dialog.cropId,
        name: parsed.data.name,
        order_index: parsed.data.order_index ?? nextOrder,
      });
      toast.success(stage ? 'Stage updated' : `Stage “${parsed.data.name}” added`);
      onSaved();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not save the stage');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={dialog.open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={stage ? `Edit stage · ${stage.name}` : 'Add growth stage'}
      description={cropName ? `Growth stage for ${cropName}. Stages are shown in order inside the crop calendar.` : undefined}
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            {stage ? 'Save changes' : 'Add stage'}
          </Button>
        </>
      }
    >
      {banner ? <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-700">{banner}</div> : null}
      <div className="grid gap-x-4 sm:grid-cols-[1fr_120px]">
        <Field label="Stage name" required error={errors.name}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Flowering, Boll formation, Harvest" error={errors.name} autoFocus />
        </Field>
        <Field label="Order" required error={errors.order_index} hint="1 shows first">
          <Input value={orderIndex} onChange={(e) => setOrderIndex(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" error={errors.order_index} />
        </Field>
      </div>
      <p className="text-[11.5px] leading-relaxed text-ink-muted">Tip: keep names short and farmer-friendly — they appear as step headings in the mobile app.</p>
    </Dialog>
  );
}

/* ─────────────────────────── Problem dialog ─────────────────────────── */

function ProblemDialog({
  dialog,
  onClose,
  onSaved,
}: {
  dialog: { open: boolean; stageId: string; problem?: CropProblem } | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const problem = dialog?.problem;
  const [name, setName] = useState(problem?.name ?? '');
  const [description, setDescription] = useState(problem?.description ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!dialog) return null;

  const submit = async () => {
    const parsed = cropProblemSchema.safeParse({ stage_id: dialog.stageId, name, description });
    if (!parsed.success) {
      const map: Record<string, string> = {};
      for (const issue of parsed.error.issues) map[String(issue.path[0])] = issue.message;
      setErrors(map);
      return;
    }
    setErrors({});
    setBanner(null);
    setBusy(true);
    try {
      await api.admin.saveCropProblem({
        id: problem?.id,
        stage_id: dialog.stageId,
        name: parsed.data.name,
        description: parsed.data.description ?? '',
      });
      toast.success(problem ? 'Problem updated' : `Problem “${parsed.data.name}” added`);
      onSaved();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not save the problem');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={dialog.open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={problem ? `Edit problem · ${problem.name}` : 'Add problem'}
      description="Describe the pest, disease or deficiency in plain language. Farmers see this on their crop calendar."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            {problem ? 'Save changes' : 'Add problem'}
          </Button>
        </>
      }
    >
      {banner ? <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-700">{banner}</div> : null}
      <Field label="Problem name" required error={errors.name}>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Pink bollworm, Leaf curl virus, Yellowing of leaves" error={errors.name} autoFocus />
      </Field>
      <Field label="Description" error={errors.description} hint="What does the farmer notice? When does it appear? Keep it simple.">
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="e.g. Larvae bore into buds and green bolls, causing rosette flowers and premature boll opening."
          error={errors.description}
        />
      </Field>
    </Dialog>
  );
}

/* ─────────────────────────── Solution dialog ─────────────────────────── */

function SolutionDialog({
  dialog,
  products,
  productById,
  onClose,
  onSaved,
}: {
  dialog: { open: boolean; problemId: string; solution?: CropSolution } | null;
  products: ProductListItem[];
  productById: Map<string, ProductListItem>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const solution = dialog?.solution;
  const [productId, setProductId] = useState(solution?.product_id ?? '');
  const [dose, setDose] = useState(solution?.per_acre_dose ?? '');
  const [note, setNote] = useState(solution?.note ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!dialog) return null;

  const grouped = useMemo(() => {
    const map = new Map<string, ProductListItem[]>();
    for (const p of products) {
      const key = p.category?.name ?? 'Other';
      const list = map.get(key) ?? [];
      list.push(p);
      map.set(key, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [products]);

  const chosen = productId ? productById.get(productId) : undefined;

  const submit = async () => {
    const parsed = cropSolutionSchema.safeParse({ problem_id: dialog.problemId, product_id: productId || null, per_acre_dose: dose, note });
    if (!parsed.success) {
      const map: Record<string, string> = {};
      for (const issue of parsed.error.issues) map[String(issue.path[0])] = issue.message;
      setErrors(map);
      return;
    }
    setErrors({});
    setBanner(null);
    setBusy(true);
    try {
      await api.admin.saveCropSolution({
        id: solution?.id,
        problem_id: dialog.problemId,
        product_id: parsed.data.product_id || null,
        per_acre_dose: parsed.data.per_acre_dose,
        note: parsed.data.note ?? '',
      });
      toast.success(solution ? 'Solution updated' : chosen ? `Solution added · ${chosen.name} can now be added to cart` : 'Solution added');
      onSaved();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not save the solution');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={dialog.open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={solution ? 'Edit recommended solution' : 'Add recommended solution'}
      description="Link a sellable product so farmers can add the right pack size straight to their cart."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            {solution ? 'Save changes' : 'Add solution'}
          </Button>
        </>
      }
    >
      {banner ? <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-700">{banner}</div> : null}
      <Field label="Recommended product" error={errors.product_id} hint="Leave unlinked to show general advice only.">
        <Select value={productId} onChange={(e) => setProductId(e.target.value)}>
          <option value="">No product — general advice</option>
          {grouped.map(([category, list]) => (
            <optgroup key={category} label={category}>
              {list.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.brand?.name ?? 'Generic'} · {formatCurrency(p.min_price)}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </Field>
      {chosen ? (
        <div className="mb-4 flex items-center gap-3 rounded-xl border border-agri-200 bg-agri-50/60 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={chosen.images[0] ?? ''} alt="" className="size-12 shrink-0 rounded-lg border border-line bg-white object-cover" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold text-ink">{chosen.name}</div>
            <div className="text-[11px] text-ink-muted">
              {chosen.category?.name ?? 'Uncategorised'} · {chosen.variants.length} pack{chosen.variants.length === 1 ? '' : 's'} · lowest {formatCurrency(chosen.min_price)}
            </div>
          </div>
          {chosen.variants.length === 0 ? <Badge tone="warning">No packs yet</Badge> : null}
        </div>
      ) : null}
      <div className="grid gap-x-4 sm:grid-cols-[180px_1fr]">
        <Field label="Per-acre dose" required error={errors.per_acre_dose}>
          <Input value={dose} onChange={(e) => setDose(e.target.value)} placeholder="e.g. 200 ml / acre" error={errors.per_acre_dose} />
        </Field>
        <Field label="Note / application guidance" error={errors.note}>
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Spray in the evening at first sign of infestation" error={errors.note} />
        </Field>
      </div>
      <p className="text-[11.5px] leading-relaxed text-ink-muted">
        In the farmer app, this appears as a one-tap <span className="font-bold">Add to cart</span> under the problem, using the product&apos;s default pack. Farmers can change the pack size in the cart.
      </p>
    </Dialog>
  );
}
