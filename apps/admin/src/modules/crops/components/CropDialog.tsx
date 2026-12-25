'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { ImageIcon } from 'lucide-react';
import { cropSchema, type Crop, type CropCalendar } from '@agriconnect/shared';
import { Button, Dialog, Field, Input } from '@/components/ui';
import { useSaveCrop } from '../hooks/useAdminCrops';

/** Add/edit crop dialog: crop name + optional cover image URL with preview. */
export function CropDialog({
  open,
  crop,
  onClose,
  onSaved,
}: {
  open: boolean;
  crop?: CropCalendar;
  onClose: () => void;
  onSaved: (crop: Crop) => void;
}) {
  const saveCrop = useSaveCrop();
  const [name, setName] = useState(crop?.name ?? '');
  const [imageUrl, setImageUrl] = useState(crop?.image_url ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);

  /** Validates and creates/updates the crop, then notifies the parent. */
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
    try {
      const saved = await saveCrop.mutateAsync({
        id: crop?.id,
        name: parsed.data.name,
        image_url: parsed.data.image_url ?? '',
      });
      toast.success(crop ? `${saved.name} updated` : `${saved.name} added to the crop calendar`);
      onSaved(saved);
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not save the crop');
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={crop ? `Edit ${crop.name}` : 'Add crop'}
      description="Crops appear as cards in the Agri Connect mobile app's crop calendar."
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={saveCrop.isPending} onClick={() => void submit()}>
            {crop ? 'Save changes' : 'Add crop'}
          </Button>
        </>
      }
    >
      {banner ? (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-700">
          {banner}
        </div>
      ) : null}
      <div className="grid gap-x-4 sm:grid-cols-[1fr_140px]">
        <Field label="Crop name" required error={errors.name}>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Sugarcane, Onion, Soybean"
            error={errors.name}
            autoFocus
          />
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
        <Input
          value={imageUrl}
          onChange={(e) => setImageUrl(e.target.value)}
          placeholder="https://images.unsplash.com/photo-…"
          error={errors.image_url}
        />
      </Field>
    </Dialog>
  );
}
