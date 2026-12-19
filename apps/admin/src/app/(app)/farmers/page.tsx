'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Eye, Plus, Power, Sprout, UserPlus, X } from 'lucide-react';
import {
  SEASONS,
  currentSeasonLabel,
  farmerCropSchema,
  formatCurrency,
  formatDate,
  normalizePhone,
  registrationSchema,
  type FarmerDetail,
  type FarmerListItem,
  type Season,
} from '@agriconnect/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { DataTable, type AdminColumn } from '@/components/data-table';
import { Avatar, Badge, Button, Card, Checkbox, Dialog, Field, Input, PageHeader, Select, StatCard, Textarea } from '@/components/ui';
import { OrderStatusPill } from '@/components/badges';

export default function FarmersPage() {
  const queryClient = useQueryClient();
  const admin = useAuth((s) => s.profile);
  const [villageFilter, setVillageFilter] = useState('');
  const [activity, setActivity] = useState<'all' | 'active_season' | 'idle' | 'never' | 'inactive'>('all');
  const [registerOpen, setRegisterOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const farmers = useQuery({ queryKey: ['farmers', 'admin'], queryFn: () => api.farmers.list({ includeInactive: true }) });
  const villages = useQuery({ queryKey: ['villages', 'admin'], queryFn: () => api.locations.listVillages() });
  const all = farmers.data ?? [];

  const filtered = useMemo(
    () =>
      all.filter((f) => {
        if (villageFilter && f.village_id !== villageFilter) return false;
        const active = f.is_active && f.profile.is_active;
        if (activity === 'active_season') return active && f.ordered_this_season;
        if (activity === 'idle') return active && !f.ordered_this_season;
        if (activity === 'never') return f.total_orders === 0;
        if (activity === 'inactive') return !active;
        return true;
      }),
    [all, villageFilter, activity],
  );

  const stats = useMemo(() => {
    const active = all.filter((f) => f.is_active && f.profile.is_active);
    return {
      total: all.length,
      activeSeason: active.filter((f) => f.ordered_this_season).length,
      idle: active.filter((f) => !f.ordered_this_season && f.total_orders > 0).length,
      never: all.filter((f) => f.total_orders === 0).length,
      inactive: all.filter((f) => !(f.is_active && f.profile.is_active)).length,
      revenue: all.reduce((s, f) => s + f.total_spent, 0),
    };
  }, [all]);

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['farmers'] }),
      queryClient.invalidateQueries({ queryKey: ['admin'] }),
      queryClient.invalidateQueries({ queryKey: ['villages'] }),
      queryClient.invalidateQueries({ queryKey: ['reports'] }),
    ]);
  };

  const toggleActive = async (f: FarmerListItem) => {
    setBusyId(f.id);
    try {
      const next = !(f.is_active && f.profile.is_active);
      await api.farmers.setActive(f.id, next);
      toast.success(next ? `${f.profile.full_name} activated` : `${f.profile.full_name} deactivated`);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update the farmer');
    } finally {
      setBusyId(null);
    }
  };

  const columns = useMemo<AdminColumn<FarmerListItem>[]>(
    () => [
      {
        id: 'farmer',
        header: 'Farmer',
        accessorFn: (f) => `${f.profile.full_name} ${f.profile.phone} ${f.village?.name ?? ''}`,
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <Avatar name={row.original.profile.full_name} />
            <div className="min-w-0">
              <div className="truncate font-bold text-ink">{row.original.profile.full_name}</div>
              <div className="truncate text-[11px] text-ink-muted">+91 {row.original.profile.phone}</div>
            </div>
          </div>
        ),
      },
      {
        id: 'village',
        header: 'Village',
        accessorFn: (f) => `${f.village?.name ?? ''} ${f.village?.taluka ?? ''}`,
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-ink">{row.original.village?.name ?? '—'}</div>
            <div className="text-[11px] text-ink-muted">{row.original.village ? `${row.original.village.taluka}, ${row.original.village.district}` : ''}</div>
          </div>
        ),
      },
      { id: 'cp', header: 'Channel partner', accessorFn: (f) => f.channel_partner?.full_name ?? '', cell: ({ row }) => row.original.channel_partner?.full_name ?? <span className="text-[11px] text-ink-muted">—</span> },
      { id: 'agro', header: 'Agronomist', accessorFn: (f) => f.agronomist?.full_name ?? '', cell: ({ row }) => row.original.agronomist?.full_name ?? <span className="text-[11px] text-ink-muted">—</span> },
      {
        id: 'crops',
        header: 'Crops',
        enableSorting: false,
        enableGlobalFilter: false,
        accessorFn: (f) => f.crops.join(', '),
        cell: ({ row }) =>
          row.original.crops.length === 0 ? (
            <span className="text-[11px] text-ink-muted">Not recorded</span>
          ) : (
            <div className="flex max-w-[160px] flex-wrap gap-1">
              {row.original.crops.slice(0, 3).map((c) => (
                <span key={c} className="rounded-md bg-agri-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-agri-700">
                  {c}
                </span>
              ))}
            </div>
          ),
      },
      {
        id: 'orders',
        header: 'Orders',
        accessorKey: 'total_orders',
        cell: ({ row }) => (
          <div>
            <div className="font-bold tabular-nums text-ink">{row.original.total_orders}</div>
            <div className="text-[11px] text-ink-muted">{formatCurrency(row.original.total_spent)}</div>
          </div>
        ),
      },
      {
        id: 'activity',
        header: 'Activity',
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => {
          const f = row.original;
          const active = f.is_active && f.profile.is_active;
          return (
            <div className="flex flex-col items-start gap-1">
              <Badge tone={!active ? 'neutral' : f.ordered_this_season ? 'success' : f.total_orders > 0 ? 'warning' : 'danger'}>
                {!active ? 'Inactive' : f.ordered_this_season ? 'Active buyer' : f.total_orders > 0 ? 'Idle this season' : 'Never purchased'}
              </Badge>
              <span className="text-[10.5px] text-ink-muted">{f.last_order_at ? `Last ${formatDate(f.last_order_at, false)}` : 'No orders yet'}</span>
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => {
          const active = row.original.is_active && row.original.profile.is_active;
          return (
            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="sm" onClick={() => setDetailId(row.original.id)}>
                <Eye className="size-3.5" /> View
              </Button>
              <Button variant={active ? 'dangerOutline' : 'secondary'} size="sm" loading={busyId === row.original.id} onClick={() => void toggleActive(row.original)}>
                <Power className="size-3.5" /> {active ? 'Deactivate' : 'Activate'}
              </Button>
            </div>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [busyId],
  );

  const villageOptions = villages.data ?? [];

  return (
    <div>
      <PageHeader
        title="Farmers"
        description="Every farmer registered through the app or by field staff. Monitor activity, crops and spend; deactivate or register on their behalf."
        actions={
          <Button onClick={() => setRegisterOpen(true)} disabled={!admin}>
            <UserPlus className="size-4" /> Register farmer
          </Button>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Total farmers" value={stats.total} hint={`${stats.inactive} inactive accounts`} tone="green" />
        <StatCard label="Active this season" value={stats.activeSeason} hint={currentSeasonLabel()} tone="blue" />
        <StatCard label="Idle this season" value={stats.idle} hint="Ordered before, not this season" tone="amber" />
        <StatCard label="Never purchased" value={stats.never} hint="No orders yet — follow up" tone="red" />
        <StatCard label="Lifetime farmer spend" value={formatCurrency(stats.revenue)} hint="Across all orders" tone="purple" />
      </div>

      <Card>
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3">
          <div className="w-52">
            <Field label="Village" className="mb-0">
              <Select value={villageFilter} onChange={(e) => setVillageFilter(e.target.value)}>
                <option value="">All villages</option>
                {villageOptions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.taluka})
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="w-52">
            <Field label="Activity" className="mb-0">
              <Select value={activity} onChange={(e) => setActivity(e.target.value as typeof activity)}>
                <option value="all">All farmers</option>
                <option value="active_season">Active this season</option>
                <option value="idle">Idle this season</option>
                <option value="never">Never purchased</option>
                <option value="inactive">Inactive accounts</option>
              </Select>
            </Field>
          </div>
          {villageFilter || activity !== 'all' ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setVillageFilter('');
                setActivity('all');
              }}
            >
              Clear filters
            </Button>
          ) : null}
        </div>
        <DataTable
          data={filtered}
          columns={columns}
          loading={farmers.isLoading}
          error={farmers.isError ? (farmers.error instanceof Error ? farmers.error.message : 'Could not load farmers') : null}
          onRetry={() => void farmers.refetch()}
          searchPlaceholder="Search farmer, phone, village, crops…"
          getRowId={(f) => f.id}
          onRowClick={(f) => setDetailId(f.id)}
          emptyTitle="No farmers in this view"
          emptyMessage="Try clearing filters or register a farmer from a village."
        />
      </Card>

      <RegisterFarmerDialog
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        onSaved={(id) => {
          setRegisterOpen(false);
          void refresh();
          setDetailId(id);
        }}
      />
      <FarmerDetailDialog
        farmerId={detailId}
        onClose={() => setDetailId(null)}
        onChanged={() => void refresh()}
      />
    </div>
  );
}

/* ─────────────────────────── Register farmer ─────────────────────────── */

function RegisterFarmerDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (farmerId: string) => void }) {
  const admin = useAuth((s) => s.profile);
  const villages = useQuery({ queryKey: ['villages', 'admin'], queryFn: () => api.locations.listVillages(), enabled: open });
  const crops = useQuery({ queryKey: ['crops', 'admin'], queryFn: () => api.catalog.listCrops(), enabled: open });

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [villageId, setVillageId] = useState('');
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [cropIds, setCropIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  const submit = async () => {
    if (!admin) return;
    const parsed = registrationSchema.safeParse({ full_name: fullName, phone, email, village_id: villageId, address, pincode, photo_url: null });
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
      const detail = await api.farmers.register(
        {
          full_name: parsed.data.full_name,
          phone: normalizePhone(parsed.data.phone),
          email: parsed.data.email || undefined,
          village_id: parsed.data.village_id,
          address: parsed.data.address,
          pincode: parsed.data.pincode,
          crop_ids: cropIds,
        },
        admin,
      );
      toast.success(`${detail.profile.full_name} registered · CP and agronomist mapped from village`);
      reset();
      onSaved(detail.id);
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not register the farmer');
    } finally {
      setBusy(false);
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
      description="The channel partner and agronomist are auto-mapped from the chosen village."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={() => { reset(); onClose(); }}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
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
        <Field label="Mobile number" required error={errors.phone} hint="Used for OTP 123456 login in the farmer app.">
          <Input value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))} placeholder="10-digit mobile" error={errors.phone} inputMode="numeric" />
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
                  {v.channel_partner ? ` · CP: ${v.channel_partner.full_name}` : ' · no CP'}
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Pincode" required error={errors.pincode}>
          <Input value={pincode} onChange={(e) => setPincode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))} placeholder="6-digit pincode" error={errors.pincode} inputMode="numeric" />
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

/* ─────────────────────────── Farmer detail ─────────────────────────── */

function FarmerDetailDialog({ farmerId, onClose, onChanged }: { farmerId: string | null; onClose: () => void; onChanged: () => void }) {
  const queryClient = useQueryClient();
  const crops = useQuery({ queryKey: ['crops', 'admin'], queryFn: () => api.catalog.listCrops(), enabled: !!farmerId });
  const detail = useQuery({ queryKey: ['farmers', 'admin', 'detail', farmerId], queryFn: () => api.farmers.getById(farmerId as string), enabled: !!farmerId });
  const f: FarmerDetail | null = detail.data ?? null;

  const [cropId, setCropId] = useState('');
  const [season, setSeason] = useState<Season>('Rabi');
  const [year, setYear] = useState(new Date().getFullYear());
  const [busy, setBusy] = useState<string | null>(null);
  const [cropError, setCropError] = useState<string | null>(null);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['farmers'] }),
      queryClient.invalidateQueries({ queryKey: ['admin'] }),
      queryClient.invalidateQueries({ queryKey: ['reports'] }),
    ]);
    onChanged();
  };

  const addCrop = async () => {
    if (!f) return;
    const parsed = farmerCropSchema.safeParse({ crop_id: cropId, season, year });
    if (!parsed.success) {
      setCropError(parsed.error.issues[0]?.message ?? 'Choose a crop');
      return;
    }
    setCropError(null);
    setBusy('add-crop');
    try {
      await api.admin.addFarmerCrop(f.id, parsed.data.crop_id, parsed.data.season, parsed.data.year);
      toast.success('Crop added to the farmer');
      setCropId('');
      await invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not add the crop');
    } finally {
      setBusy(null);
    }
  };

  const removeCrop = async (id: string) => {
    if (!f) return;
    setBusy(`crop-${id}`);
    try {
      await api.admin.removeFarmerCrop(f.id, id);
      toast.success('Crop removed');
      await invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not remove the crop');
    } finally {
      setBusy(null);
    }
  };

  const toggleActive = async () => {
    if (!f) return;
    setBusy('toggle');
    try {
      const next = !(f.is_active && f.profile.is_active);
      await api.farmers.setActive(f.id, next);
      toast.success(next ? 'Farmer activated' : 'Farmer deactivated');
      await invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update the farmer');
    } finally {
      setBusy(null);
    }
  };

  const active = f ? f.is_active && f.profile.is_active : false;

  return (
    <Dialog
      open={!!farmerId}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={f ? f.profile.full_name : 'Farmer profile'}
      description={f ? `${f.village?.name ?? '—'} · +91 ${f.profile.phone}` : 'Loading farmer…'}
      size="xl"
      footer={
        f ? (
          <>
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button variant={active ? 'dangerOutline' : 'secondary'} loading={busy === 'toggle'} onClick={() => void toggleActive()}>
              <Power className="size-4" /> {active ? 'Deactivate farmer' : 'Activate farmer'}
            </Button>
          </>
        ) : undefined
      }
    >
      {detail.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-14" />
          ))}
        </div>
      ) : detail.isError || !f ? (
        <p className="py-8 text-center text-sm text-ink-muted">Farmer not found.</p>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={active ? 'success' : 'danger'} dot>{active ? 'Active account' : 'Inactive account'}</Badge>
            <Badge tone={f.ordered_this_season ? 'success' : f.total_orders > 0 ? 'warning' : 'danger'}>
              {f.ordered_this_season ? 'Ordered this season' : f.total_orders > 0 ? 'Idle this season' : 'Never purchased'}
            </Badge>
            <Badge tone="neutral">Registered {formatDate(f.created_at)}</Badge>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line p-3.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">Contact & farm</div>
              <dl className="mt-2 space-y-1.5 text-xs">
                <div className="flex justify-between gap-3"><dt className="text-ink-muted">Phone</dt><dd className="font-semibold text-ink">+91 {f.profile.phone}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-ink-muted">Email</dt><dd className="truncate font-semibold text-ink">{f.profile.email ?? '—'}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-ink-muted">Village</dt><dd className="font-semibold text-ink">{f.village ? `${f.village.name}, ${f.village.taluka}` : '—'}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-ink-muted">District / state</dt><dd className="font-semibold text-ink">{f.village ? `${f.village.district}, ${f.village.state}` : '—'}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-ink-muted">Pincode</dt><dd className="font-semibold text-ink">{f.pincode ?? f.village?.pincode ?? '—'}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-ink-muted">Address</dt><dd className="max-w-[62%] text-right font-semibold text-ink">{f.address ?? '—'}</dd></div>
              </dl>
            </div>
            <div className="rounded-xl border border-line p-3.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">Mapping & spend</div>
              <dl className="mt-2 space-y-1.5 text-xs">
                <div className="flex justify-between gap-3"><dt className="text-ink-muted">Channel partner</dt><dd className="font-semibold text-ink">{f.channel_partner?.full_name ?? 'Not assigned'}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-ink-muted">Agronomist</dt><dd className="font-semibold text-ink">{f.agronomist?.full_name ?? 'Not assigned'}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-ink-muted">Total orders</dt><dd className="font-semibold text-ink">{f.total_orders}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-ink-muted">Total spent</dt><dd className="font-semibold text-ink">{formatCurrency(f.total_spent)}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-ink-muted">Last order</dt><dd className="font-semibold text-ink">{f.last_order_at ? formatDate(f.last_order_at) : 'Never'}</dd></div>
              </dl>
            </div>
          </div>

          <div>
            <div className="mb-2 text-sm font-bold text-ink">Crops grown</div>
            {f.crops_detail.length === 0 ? (
              <p className="mb-2 rounded-xl border border-dashed border-line px-3 py-2.5 text-xs text-ink-muted">No crops recorded yet. Add a crop so recommendations and crop calendars can be personalised.</p>
            ) : (
              <div className="mb-2 flex flex-wrap gap-2">
                {f.crops_detail.map((c) => (
                  <span key={`${c.crop_id}-${c.season}-${c.year}`} className="inline-flex items-center gap-1.5 rounded-full border border-agri-200 bg-agri-50 py-1 pl-2.5 pr-1 text-xs font-bold text-agri-700">
                    <Sprout className="size-3.5" /> {c.name} · {c.season} {c.year}
                    <button
                      type="button"
                      disabled={busy === `crop-${c.crop_id}`}
                      onClick={() => void removeCrop(c.crop_id)}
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

          <div>
            <div className="mb-2 text-sm font-bold text-ink">Recent orders</div>
            {f.recent_orders.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line px-3 py-3 text-xs text-ink-muted">This farmer has not placed any orders yet.</p>
            ) : (
              <div className="space-y-2">
                {f.recent_orders.slice(0, 6).map((o) => (
                  <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2.5">
                    <div>
                      <div className="text-[13px] font-bold text-ink">{o.order_no}</div>
                      <div className="text-[11px] text-ink-muted">
                        {formatDate(o.created_at, false)} · {o.items.length} item{o.items.length === 1 ? '' : 's'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-extrabold tabular-nums text-ink">{formatCurrency(o.total)}</span>
                      <OrderStatusPill status={o.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}
