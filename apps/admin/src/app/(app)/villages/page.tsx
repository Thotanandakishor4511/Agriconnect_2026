'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Pencil, Plus, Power } from 'lucide-react';
import { villageSchema, type VillageRow } from '@agriconnect/shared';
import { api } from '@/lib/api';
import { DataTable, type AdminColumn } from '@/components/data-table';
import { Badge, Button, Card, Dialog, Field, Input, PageHeader, Select, StatCard } from '@/components/ui';

export default function VillagesPage() {
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<VillageRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const villages = useQuery({ queryKey: ['villages', 'admin'], queryFn: () => api.locations.listVillages() });
  const users = useQuery({ queryKey: ['users', 'admin'], queryFn: () => api.admin.listUserProfiles() });
  const cps = useMemo(() => (users.data ?? []).filter((u) => u.role === 'channel_partner'), [users.data]);
  const all = villages.data ?? [];

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['villages'], refetchType: 'active' }),
      queryClient.invalidateQueries({ queryKey: ['users'], refetchType: 'active' }),
      queryClient.invalidateQueries({ queryKey: ['admin'], refetchType: 'active' }),
      queryClient.invalidateQueries({ queryKey: ['reports'], refetchType: 'active' }),
    ]);
  };

  const assignCp = async (v: VillageRow, channelPartnerId: string) => {
    setBusyId(v.id);
    try {
      await api.admin.assignChannelPartnerToVillageById(v.id, channelPartnerId || null);
      toast.success(channelPartnerId ? `${v.name} assigned to ${cps.find((c) => c.id === channelPartnerId)?.full_name ?? 'Channel Partner'}` : `${v.name} is now unassigned`);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not assign the Channel Partner');
    } finally {
      setBusyId(null);
    }
  };

  const toggleActive = async (v: VillageRow) => {
    setBusyId(v.id);
    try {
      await api.admin.updateVillageActiveStatusById(v.id, !v.is_active);
      toast.success(v.is_active ? `${v.name} deactivated` : `${v.name} activated`);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update the village');
    } finally {
      setBusyId(null);
    }
  };

  const columns = useMemo<AdminColumn<VillageRow>[]>(
    () => [
      {
        id: 'name',
        header: 'Village',
        accessorKey: 'name',
        cell: ({ row }) => (
          <div>
            <div className="font-bold text-ink">{row.original.name}</div>
            <div className="text-[11px] text-ink-muted">
              {row.original.taluka} · {row.original.district} · {row.original.state} · {row.original.pincode}
            </div>
          </div>
        ),
      },
      {
        id: 'cp',
        header: 'Channel partner',
        accessorFn: (v) => v.channel_partner?.full_name ?? 'Unassigned',
        cell: ({ row }) => (
          <div className="w-44" onClick={(e) => e.stopPropagation()}>
            <Select
              value={row.original.assigned_channel_partner_id ?? ''}
              disabled={busyId === row.original.id}
              onChange={(e) => void assignCp(row.original, e.target.value)}
              aria-label={`Channel partner for ${row.original.name}`}
              className="h-9 text-xs"
            >
              <option value="">Unassigned</option>
              {cps.map((cp) => (
                <option key={cp.id} value={cp.id}>
                  {cp.full_name}
                </option>
              ))}
            </Select>
          </div>
        ),
      },
      {
        id: 'agronomists',
        header: 'Agronomists covering',
        enableSorting: false,
        accessorFn: (v) => v.agronomists.map((a) => a.full_name).join(', '),
        cell: ({ row }) =>
          row.original.agronomists.length === 0 ? (
            <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">No agronomist</span>
          ) : (
            <div className="flex max-w-[220px] flex-wrap gap-1">
              {row.original.agronomists.map((a) => (
                <span key={a.id} className="rounded-md bg-violet-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-violet-700 dark:bg-violet-950/50 dark:text-violet-300">
                  {a.full_name}
                </span>
              ))}
            </div>
          ),
      },
      {
        id: 'farmers',
        header: 'Farmers',
        accessorKey: 'farmers_count',
        cell: ({ row }) => <span className="font-bold tabular-nums text-ink">{row.original.farmers_count}</span>,
      },
      {
        id: 'orders',
        header: 'Orders',
        accessorKey: 'orders_count',
        cell: ({ row }) => <span className="tabular-nums">{row.original.orders_count}</span>,
      },
      {
        id: 'status',
        header: 'Status',
        accessorKey: 'is_active',
        cell: ({ row }) => <Badge tone={row.original.is_active ? 'success' : 'danger'} dot>{row.original.is_active ? 'Active' : 'Inactive'}</Badge>,
        sortingFn: (a, b) => Number(a.original.is_active) - Number(b.original.is_active),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="sm" onClick={() => setEditing(row.original)}>
              <Pencil className="size-3.5" /> Edit
            </Button>
            <Button variant={row.original.is_active ? 'dangerOutline' : 'secondary'} size="sm" loading={busyId === row.original.id} onClick={() => void toggleActive(row.original)}>
              <Power className="size-3.5" /> {row.original.is_active ? 'Disable' : 'Enable'}
            </Button>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [busyId, cps],
  );

  const unassigned = all.filter((v) => !v.assigned_channel_partner_id).length;
  const uncovered = all.filter((v) => v.agronomists.length === 0).length;
  const districts = new Set(all.map((v) => `${v.district}`)).size;
  const talukas = new Set(all.map((v) => `${v.district}/${v.taluka}`)).size;

  return (
    <div>
      <PageHeader
        title="Villages"
        description="A farmer's Channel Partner is decided by their village. Assign Channel Partners here and control which villages are accepting registrations."
        actions={
          <Button onClick={() => setFormOpen(true)}>
            <Plus className="size-4" /> Add village
          </Button>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Villages" value={all.length} hint={`${all.filter((v) => v.is_active).length} active`} tone="green" />
        <StatCard label="Districts / talukas" value={`${districts} / ${talukas}`} hint="Maharashtra coverage" tone="blue" />
        <StatCard label="Villages without a Channel Partner" value={unassigned} hint="Farmers there will have no Channel Partner" tone={unassigned > 0 ? 'amber' : 'green'} />
        <StatCard label="Villages without an agronomist" value={uncovered} hint="No advisory coverage yet" tone={uncovered > 0 ? 'amber' : 'green'} />
      </div>

      <Card>
        <DataTable
          data={all}
          columns={columns}
          loading={villages.isLoading}
          error={villages.isError ? (villages.error instanceof Error ? villages.error.message : 'Could not load villages') : null}
          onRetry={() => void villages.refetch()}
          searchPlaceholder="Search village, taluka, district, Channel Partner…"
          getRowId={(v) => v.id}
          initialPageSize={12}
          emptyTitle="No villages yet"
        />
      </Card>

      <VillageFormDialog
        key={editing?.id ?? (formOpen ? 'new' : 'closed')}
        open={formOpen || !!editing}
        village={editing ?? undefined}
        cps={cps}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSaved={() => {
          setFormOpen(false);
          setEditing(null);
          void refresh();
        }}
      />
    </div>
  );
}

function VillageFormDialog({
  open,
  village,
  cps,
  onClose,
  onSaved,
}: {
  open: boolean;
  village?: VillageRow;
  cps: { id: string; full_name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const editing = !!village;
  const [name, setName] = useState(village?.name ?? '');
  const [taluka, setTaluka] = useState(village?.taluka ?? '');
  const [district, setDistrict] = useState(village?.district ?? 'Nashik');
  const [state, setState] = useState(village?.state ?? 'Maharashtra');
  const [pincode, setPincode] = useState(village?.pincode ?? '');
  const [channelPartnerId, setChannelPartnerId] = useState(village?.assigned_channel_partner_id ?? '');
  const [isActive, setIsActive] = useState(village?.is_active ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const parsed = villageSchema.safeParse({
      name,
      taluka,
      district,
      state,
      pincode,
      assigned_channel_partner_id: channelPartnerId || null,
      is_active: isActive,
    });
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
      const saved = await api.admin.saveVillageRecord({ ...parsed.data, id: village?.id });
      toast.success(editing ? `${saved.name} updated` : `${saved.name} added`);
      onSaved();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not save the village');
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
      title={editing ? `Edit ${village?.name}` : 'Add village'}
      description="Farmers registering in this village are auto-mapped to its Channel Partner and the agronomists covering it."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            {editing ? 'Save changes' : 'Add village'}
          </Button>
        </>
      }
    >
      {banner ? <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-700">{banner}</div> : null}
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="Village name" required error={errors.name} className="sm:col-span-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Pimpalgaon" error={errors.name} autoFocus />
        </Field>
        <Field label="Taluka" required error={errors.taluka}>
          <Input value={taluka} onChange={(e) => setTaluka(e.target.value)} placeholder="e.g. Niphad" error={errors.taluka} />
        </Field>
        <Field label="District" required error={errors.district}>
          <Input value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="e.g. Nashik" error={errors.district} />
        </Field>
        <Field label="State" required error={errors.state}>
          <Input value={state} onChange={(e) => setState(e.target.value)} error={errors.state} />
        </Field>
        <Field label="Pincode" required error={errors.pincode}>
          <Input value={pincode} onChange={(e) => setPincode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))} placeholder="6-digit pincode" error={errors.pincode} inputMode="numeric" />
        </Field>
        <Field label="Channel Partner" hint="Farmers in this village are mapped to this Channel Partner. Changing it re-maps existing farmers." className="sm:col-span-2">
          <Select value={channelPartnerId} onChange={(e) => setChannelPartnerId(e.target.value)}>
            <option value="">Unassigned</option>
            {cps.map((cp) => (
              <option key={cp.id} value={cp.id}>
                {cp.full_name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <label className="mt-1 flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink-soft">
        <input type="checkbox" className="size-4 accent-agri-600" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
        Village is active (accepting new farmer registrations)
      </label>
    </Dialog>
  );
}
