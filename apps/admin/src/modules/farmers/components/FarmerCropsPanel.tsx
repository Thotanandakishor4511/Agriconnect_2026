'use client';

import React, { useState } from 'react';
import { Plus, Sprout, X } from 'lucide-react';
import { SEASONS, farmerCropSchema, type FarmerDetail, type Season } from '@agriconnect/shared';
import { Button, Field, Input, Select } from '@/components/ui';
import { useAddFarmerCrop, useAdminCrops, useRemoveFarmerCrop } from '../hooks/useAdminFarmers';

/** Crops grown by one farmer, with add (crop + season + year) and remove actions. */
export function FarmerCropsPanel({ farmer }: { farmer: FarmerDetail }) {
  const crops = useAdminCrops(true);
  const addFarmerCrop = useAddFarmerCrop();
  const removeFarmerCrop = useRemoveFarmerCrop();

  const [cropId, setCropId] = useState('');
  const [season, setSeason] = useState<Season>('Rabi');
  const [year, setYear] = useState(new Date().getFullYear());
  const [busy, setBusy] = useState<string | null>(null);
  const [cropError, setCropError] = useState<string | null>(null);

  /** Validates and adds the selected crop to this farmer. */
  const addCrop = async () => {
    const parsed = farmerCropSchema.safeParse({ crop_id: cropId, season, year });
    if (!parsed.success) {
      setCropError(parsed.error.issues[0]?.message ?? 'Choose a crop');
      return;
    }
    setCropError(null);
    setBusy('add-crop');
    try {
      await addFarmerCrop.mutateAsync({
        farmerId: farmer.id,
        cropId: parsed.data.crop_id,
        season: parsed.data.season,
        year: parsed.data.year,
      });
      setCropId('');
    } catch {
      // Error toast is shown by useAddFarmerCrop.
    } finally {
      setBusy(null);
    }
  };

  /** Removes one crop from this farmer. */
  const removeCrop = async (id: string, season: string, year: number) => {
    setBusy(`crop-${id}-${season}-${year}`);
    try {
      await removeFarmerCrop.mutateAsync({ farmerId: farmer.id, cropId: id, season: season as Season, year });
    } catch {
      // Error toast is shown by useRemoveFarmerCrop.
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <div className="mb-2 text-sm font-bold text-ink">Crops grown</div>
      {farmer.crops_detail.length === 0 ? (
        <p className="mb-2 rounded-xl border border-dashed border-line px-3 py-2.5 text-xs text-ink-muted">
          No crops recorded yet. Add a crop so recommendations and crop calendars can be personalised.
        </p>
      ) : (
        <div className="mb-2 flex flex-wrap gap-2">
          {farmer.crops_detail.map((c) => (
            <span
              key={`${c.crop_id}-${c.season}-${c.year}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-agri-200 bg-agri-50 py-1 pl-2.5 pr-1 text-xs font-bold text-agri-700"
            >
              <Sprout className="size-3.5" /> {c.name} · {c.season} {c.year}
              <button
                type="button"
                disabled={busy === `crop-${c.crop_id}-${c.season}-${c.year}`}
                onClick={() => void removeCrop(c.crop_id, c.season, c.year)}
                className="cursor-pointer rounded-full p-0.5 hover:bg-agri-200 disabled:opacity-40"
                aria-label={`Remove ${c.name}`}
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-end gap-2 rounded-xl border border-line bg-cream/50 p-3">
        <div className="min-w-[160px] flex-1">
          <Field label="Crop" className="mb-0" error={cropError ?? undefined}>
            <Select value={cropId} onChange={(e) => setCropId(e.target.value)}>
              <option value="">Select crop</option>
              {(crops.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="w-32">
          <Field label="Season" className="mb-0">
            <Select value={season} onChange={(e) => setSeason(e.target.value as Season)}>
              {SEASONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="w-24">
          <Field label="Year" className="mb-0">
            <Input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} min={2000} max={2100} />
          </Field>
        </div>
        <Button size="sm" loading={busy === 'add-crop'} onClick={() => void addCrop()}>
          <Plus className="size-3.5" /> Add crop
        </Button>
      </div>
    </div>
  );
}
