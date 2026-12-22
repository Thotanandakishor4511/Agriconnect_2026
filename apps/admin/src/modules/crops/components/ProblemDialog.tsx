'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { cropProblemSchema } from '@agriconnect/shared';
import { Button, Dialog, Field, Input, Textarea } from '@/components/ui';
import { useSaveCropProblem } from '../hooks/useAdminCrops';
import type { ProblemDialogState } from './types';

/** Add/edit problem dialog: problem name and farmer-friendly description. */
export function ProblemDialog({
  dialog,
  onClose,
  onSaved,
}: {
  dialog: ProblemDialogState;
  onClose: () => void;
  onSaved: () => void;
}) {
  const problem = dialog?.problem;
  const saveCropProblem = useSaveCropProblem();
  const [name, setName] = useState(problem?.name ?? '');
  const [description, setDescription] = useState(problem?.description ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);

  if (!dialog) return null;

  /** Validates and creates/updates the problem, then notifies the parent. */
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
    try {
      await saveCropProblem.mutateAsync({
        id: problem?.id,
        stage_id: dialog.stageId,
        name: parsed.data.name,
        description: parsed.data.description ?? '',
      });
      toast.success(problem ? 'Problem updated' : `Problem “${parsed.data.name}” added`);
      onSaved();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not save the problem');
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
          <Button loading={saveCropProblem.isPending} onClick={() => void submit()}>
            {problem ? 'Save changes' : 'Add problem'}
          </Button>
        </>
      }
    >
      {banner ? (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-700">
          {banner}
        </div>
      ) : null}
      <Field label="Problem name" required error={errors.name}>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Pink bollworm, Leaf curl virus, Yellowing of leaves"
          error={errors.name}
          autoFocus
        />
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
