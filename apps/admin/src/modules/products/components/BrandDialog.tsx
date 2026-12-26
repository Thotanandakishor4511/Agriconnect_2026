'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import type { Brand } from '@agriconnect/shared';
import { Button, Dialog, Field, Input } from '@/components/ui';
import { useSaveBrand } from '../hooks/useAdminProducts';

/** Add/edit brand dialog (name + optional logo URL). */
export function BrandDialog({
  open,
  brand,
  onClose,
  onSaved,
}: {
  open: boolean;
  brand?: Brand;
  onClose: () => void;
  onSaved: () => void;
}) {
  const saveBrand = useSaveBrand();
  const [name, setName] = useState(brand?.name ?? '');
  const [logoUrl, setLogoUrl] = useState(brand?.logo_url ?? '');
  const [error, setError] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Validates and creates/updates the brand, then notifies the parent. */
  const submit = async () => {
    if (name.trim().length < 2) {
      setError('Brand name must be at least 2 characters');
      setLogoError(null);
      return;
    }
    if (logoUrl.trim() && !/^https?:\/\//.test(logoUrl.trim())) {
      setLogoError('Logo must be a valid http(s) URL');
      setError(null);
      return;
    }
    setError(null);
    setLogoError(null);
    setBusy(true);
    try {
      await saveBrand.mutateAsync({ id: brand?.id, name: name.trim(), logo_url: logoUrl.trim() || null });
      toast.success(brand ? 'Brand updated' : 'Brand added');
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the brand');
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
      title={brand ? `Edit ${brand.name}` : 'Add brand'}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            Save brand
          </Button>
        </>
      }
    >
      {error ? <div className="mb-3 rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-[13px] font-semibold text-danger">{error}</div> : null}
      <Field label="Brand name" required>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. GreenGrow Agro" autoFocus />
      </Field>
      <Field label="Logo URL (optional)" error={logoError ?? undefined}>
        <Input value={logoUrl} onChange={(e) => { setLogoUrl(e.target.value); setLogoError(null); }} placeholder="https://…" error={logoError ?? undefined} />
      </Field>
    </Dialog>
  );
}
