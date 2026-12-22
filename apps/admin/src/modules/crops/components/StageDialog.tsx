'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { cropStageSchema } from '@agriconnect/shared';
import { Button, Dialog, Field, Input } from '@/components/ui';
import { useSaveCropStage } from '../hooks/useAdminCrops';
import type { StageDialogState } from './types';

/** Add/edit growth stage dialog with stage name and display order. */
export function StageDialog({
  dialog,
  cropName,
  nextOrder,
  onClose,
  onSaved,
}: {
  dialog: StageDialogState;
  cropName: string;
  nextOrder: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const stage = dialog?.stage;
  const saveCropStage = useSaveCropStage();
  const [name, setName] = useState(stage?.name ?? '');
  const [orderIndex, setOrderIndex] = useState(String(stage?.order_index ?? nextOrder));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);

  if (!dialog) return null;

  /** Validates and creates/updates the stage, then notifies the parent. */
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
    try {
      await saveCropStage.mutateAsync({
        id: stage?.id,
        crop_id: dialog.cropId,
        name: parsed.data.name,
        order_index: parsed.data.order_index ?? nextOrder,
      });
      toast.success(stage ? 'Stage updated' : `Stage “${parsed.data.name}” added`);
      onSaved();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not save the stage');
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
          <Button loading={saveCropStage.isPending} onClick={() => void submit()}>
            {stage ? 'Save changes' : 'Add stage'}
          </Button>
        </>
      }
    >
      {banner ? (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-700">
          {banner}
        </div>
      ) : null}
      <div className="grid gap-x-4 sm:grid-cols-[1fr_120px]">
        <Field label="Stage name" required error={errors.name}>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Flowering, Boll formation, Harvest"
            error={errors.name}
            autoFocus
          />
        </Field>
        <Field label="Order" required error={errors.order_index} hint="1 shows first">
          <Input
            value={orderIndex}
            onChange={(e) => setOrderIndex(e.target.value.replace(/[^0-9]/g, ''))}
            inputMode="numeric"
            error={errors.order_index}
          />
        </Field>
      </div>
      <p className="text-[11.5px] leading-relaxed text-ink-muted">
        Tip: keep names short and farmer-friendly — they appear as step headings in the mobile app.
      </p>
    </Dialog>
  );
}
