'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { Plus } from 'lucide-react';
import { normalizePhone, registrationSchema } from '@agriconnect/shared';
import { Button, Checkbox, Dialog, Field, Input, Select, Textarea } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useAdminCrops, useAdminVillages, useRegisterFarmer } from '../hooks/useAdminFarmers';

/** Modal form to register a farmer (Edge Function creates the login + farmer row). */
export function RegisterFarmerDialog({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (farmerId: string) => void;
}) {
  const admin = useAuth((s) => s.profile);
  const villages = useAdminVillages(open);
  const crops = useAdminCrops(open);
  const registerFarmer = useRegisterFarmer();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [villageId, setVillageId] = useState('');
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [cropIds, setCropIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);

  /** Clears the form back to its initial values. */
  const reset = () => {
    setFullName('');
    setPhone('');
    setEmail('');
    setVillageId('');
    setAddress('');
    setPincode('');
    setCropIds([]);
    setErrors({});
    setBanner(null);
  };

  /** Validates the form and registers the farmer through the API. */
  const submit = async () => {
    if (!admin) return;
    const parsed = registrationSchema.safeParse({
      full_name: fullName,
      phone,
      email,
      village_id: villageId,
      address,
      pincode,
      photo_url: null,
    });
    if (!parsed.success) {
      const map: Record<string, string> = {};
      for (const issue of parsed.error.issues) map[String(issue.path[0])] = issue.message;
      setErrors(map);
      return;
    }
    setErrors({});
    setBanner(null);
    try {
      const detail = await registerFarmer.mutateAsync({
        full_name: parsed.data.full_name,
        phone: normalizePhone(parsed.data.phone),
        email: parsed.data.email || undefined,
        village_id: parsed.data.village_id,
        address: parsed.data.address,
        pincode: parsed.data.pincode,
        crop_ids: cropIds,
      });
      toast.success(`${detail.profile.full_name} registered · Channel Partner and agronomist mapped from village`);
      reset();
      onSaved(detail.id);
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not register the farmer');
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          reset();
          onClose();
        }
      }}
      title="Register farmer"
      description="The Channel Partner and agronomist are auto-mapped from the chosen village."
      size="lg"
      footer={
        <>
          <Button
            variant="outline"
            onClick={() => {
              reset();
              onClose();
            }}
          >
            Cancel
          </Button>
          <Button loading={registerFarmer.isPending} onClick={() => void submit()}>
            <Plus className="size-4" /> Register farmer
          </Button>
        </>
      }
    >
      {banner ? <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-700">{banner}</div> : null}
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="Full name" required error={errors.full_name}>
          <Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Shankar Pawar" error={errors.full_name} autoFocus />
        </Field>
        <Field label="Mobile number" required error={errors.phone} hint="Used for OTP 123456 login in the Agri Connect mobile app.">
          <Input
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))}
            placeholder="10-digit mobile"
            error={errors.phone}
            inputMode="numeric"
          />
        </Field>
        <Field label="Village" required error={errors.village_id}>
          <Select
            value={villageId}
            onChange={(e) => {
              setVillageId(e.target.value);
              const v = (villages.data ?? []).find((x) => x.id === e.target.value);
              if (v && !pincode) setPincode(v.pincode);
            }}
            error={errors.village_id}
          >
            <option value="">{villages.isLoading ? 'Loading villages…' : 'Select village'}</option>
            {(villages.data ?? [])
              .filter((v) => v.is_active)
              .map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} — {v.taluka}, {v.district}
                  {v.channel_partner ? ` · Channel Partner: ${v.channel_partner.full_name}` : ' · no Channel Partner'}
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Pincode" required error={errors.pincode}>
          <Input
            value={pincode}
            onChange={(e) => setPincode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
            placeholder="6-digit pincode"
            error={errors.pincode}
            inputMode="numeric"
          />
        </Field>
        <Field label="Address" required error={errors.address} className="sm:col-span-2">
          <Textarea value={address} onChange={(e) => setAddress(e.target.value)} placeholder="House / Gat number, landmark" error={errors.address} />
        </Field>
        <Field label="Email (optional)" error={errors.email} className="sm:col-span-2">
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="farmer@example.com" error={errors.email} />
        </Field>
      </div>
      <div>
        <div className="mb-1.5 text-xs font-semibold text-ink-soft">Crops grown this season (optional)</div>
        <div className="grid gap-2 sm:grid-cols-3">
          {(crops.data ?? []).map((c) => (
            <Checkbox
              key={c.id}
              checked={cropIds.includes(c.id)}
              onChange={() => setCropIds((prev) => (prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]))}
              label={<span className="font-semibold">{c.name}</span>}
            />
          ))}
        </div>
      </div>
    </Dialog>
  );
}
