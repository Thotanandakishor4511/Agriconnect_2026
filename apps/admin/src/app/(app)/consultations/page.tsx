'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarDays, PhoneCall, MapPin, Eye, RotateCcw } from 'lucide-react';
import {
  CONSULTATION_STATUSES,
  CONSULTATION_STATUS_LABELS,
  CONSULTATION_TYPES,
  CONSULTATION_TYPE_LABELS,
  formatDate,
  formatDateTime,
  toDateKey,
  type ConsultationRow,
  type ConsultationStatus,
  type ConsultationType,
} from '@agriconnect/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { DataTable, type AdminColumn } from '@/components/data-table';
import { Avatar, Badge, Button, Card, Dialog, Field, Input, PageHeader, Select, StatCard } from '@/components/ui';
import { ConsultationPill } from '@/components/badges';

export default function ConsultationsPage() {
  const queryClient = useQueryClient();
  const profile = useAuth((s) => s.profile);
  const [status, setStatus] = useState<'all' | ConsultationStatus>('all');
  const [type, setType] = useState<'all' | ConsultationType>('all');
  const [openId, setOpenId] = useState<string | null>(null);

  const consultations = useQuery({
    queryKey: ['consultations', 'admin'],
    queryFn: () => api.consultations.listConsultationRequests(profile!),
    enabled: !!profile,
  });
  const users = useQuery({ queryKey: ['users', 'admin'], queryFn: () => api.admin.listUserProfiles(), enabled: !!profile });
  const agronomists = useMemo(() => (users.data ?? []).filter((u) => u.role === 'agronomist' && u.is_active), [users.data]);

  const all = consultations.data ?? [];
  const filtered = useMemo(
    () =>
      all
        .filter((c) => (status === 'all' ? true : c.status === status))
        .filter((c) => (type === 'all' ? true : c.type === type))
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [all, status, type],
  );

  const counts = useMemo(
    () => ({
      requested: all.filter((c) => c.status === 'requested').length,
      scheduled: all.filter((c) => c.status === 'scheduled').length,
      completed: all.filter((c) => c.status === 'completed').length,
      cancelled: all.filter((c) => c.status === 'cancelled').length,
    }),
    [all],
  );

  const selected = all.find((c) => c.id === openId) ?? null;

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['consultations'], refetchType: 'active' }),
      queryClient.invalidateQueries({ queryKey: ['admin'], refetchType: 'active' }),
      queryClient.invalidateQueries({ queryKey: ['reports'], refetchType: 'active' }),
    ]);
  };

  const columns = useMemo<AdminColumn<ConsultationRow>[]>(
    () => [
      {
        id: 'farmer',
        header: 'Farmer',
        accessorFn: (c) => `${c.farmer_name} ${c.farmer_phone} ${c.village_name ?? ''} ${c.notes ?? ''}`,
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <Avatar name={row.original.farmer_name} size="sm" />
            <div>
              <div className="font-bold text-ink">{row.original.farmer_name}</div>
              <div className="text-[11px] text-ink-muted">{row.original.village_name ?? '—'} · +91 {row.original.farmer_phone}</div>
            </div>
          </div>
        ),
      },
      {
        id: 'type',
        header: 'Type',
        accessorKey: 'type',
        cell: ({ row }) => (
          <Badge tone={row.original.type === 'call' ? 'info' : 'purple'}>
            {row.original.type === 'call' ? <PhoneCall className="size-3" /> : <MapPin className="size-3" />}
            {CONSULTATION_TYPE_LABELS[row.original.type]}
          </Badge>
        ),
      },
      {
        id: 'preferred',
        header: 'Preferred date',
        accessorKey: 'preferred_date',
        cell: ({ row }) => (
          <div className="whitespace-nowrap">
            <div className="font-semibold text-ink">{formatDate(row.original.preferred_date)}</div>
            <div className="text-[11px] text-ink-muted">Requested {formatDate(row.original.created_at, false)}</div>
          </div>
        ),
      },
      {
        id: 'agronomist',
        header: 'Assigned to',
        accessorFn: (c) => c.assigned_agronomist_name ?? '',
        cell: ({ row }) => row.original.assigned_agronomist_name ?? <span className="text-[11px] text-ink-muted">Unassigned</span>,
      },
      { id: 'status', header: 'Status', accessorKey: 'status', cell: ({ row }) => <ConsultationPill status={row.original.status} /> },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => (
          <Button variant="outline" size="sm" onClick={() => setOpenId(row.original.id)}>
            <Eye className="size-3.5" /> Manage
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <div>
      <PageHeader title="Consultations" description="Farmers can request an expert call or a field visit. Route requests to an agronomist and keep the status current." />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Requested" value={counts.requested} hint="Awaiting scheduling" icon={<CalendarDays className="size-4" />} tone="amber" />
        <StatCard label="Scheduled" value={counts.scheduled} hint="Assigned and planned" tone="blue" />
        <StatCard label="Completed" value={counts.completed} hint="Consultation delivered" tone="green" />
        <StatCard label="Cancelled" value={counts.cancelled} hint="No longer needed" tone="neutral" />
      </div>

      <Card>
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3">
          <div className="w-44">
            <Field label="Status" className="mb-0">
              <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
                <option value="all">All statuses</option>
                {CONSULTATION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {CONSULTATION_STATUS_LABELS[s]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="w-44">
            <Field label="Type" className="mb-0">
              <Select value={type} onChange={(e) => setType(e.target.value as typeof type)}>
                <option value="all">All types</option>
                {CONSULTATION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {CONSULTATION_TYPE_LABELS[t]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {status !== 'all' || type !== 'all' ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setStatus('all');
                setType('all');
              }}
            >
              <RotateCcw className="size-3.5" /> Clear filters
            </Button>
          ) : null}
        </div>
        <DataTable
          data={filtered}
          columns={columns}
          loading={consultations.isLoading}
          error={consultations.isError ? (consultations.error instanceof Error ? consultations.error.message : 'Could not load consultations') : null}
          onRetry={() => void consultations.refetch()}
          searchPlaceholder="Search farmer, village, phone, notes…"
          getRowId={(c) => c.id}
          onRowClick={(c) => setOpenId(c.id)}
          emptyTitle="No consultation requests"
          emptyMessage="When farmers request a call or field visit from their app, the request lands here."
        />
      </Card>

      <ConsultationDialog
        key={selected?.id ?? 'closed'}
        consultation={selected}
        agronomists={agronomists.map((a) => ({ id: a.id, name: a.full_name }))}
        onClose={() => setOpenId(null)}
        onSaved={() => {
          setOpenId(null);
          void refresh();
        }}
      />
    </div>
  );
}

function ConsultationDialog({
  consultation,
  agronomists,
  onClose,
  onSaved,
}: {
  consultation: ConsultationRow | null;
  agronomists: { id: string; name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const profile = useAuth((s) => s.profile);
  const [status, setStatus] = useState<ConsultationStatus>(consultation?.status ?? 'requested');
  const [agronomistId, setAgronomistId] = useState(consultation?.assigned_agronomist_id ?? '');
  const [preferredDate, setPreferredDate] = useState(consultation?.preferred_date ?? toDateKey());
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!consultation) return;
    setStatus(consultation.status);
    setAgronomistId(consultation.assigned_agronomist_id ?? '');
    setPreferredDate(consultation.preferred_date);
    setBanner(null);
  }, [consultation]);

  const save = async () => {
    if (!consultation || !profile) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(preferredDate)) {
      setBanner('Pick a valid preferred date');
      return;
    }
    if (status === 'scheduled' && !agronomistId) {
      setBanner('Assign an agronomist before scheduling');
      return;
    }
    setBanner(null);
    setBusy(true);
    try {
      await api.consultations.updateConsultationById(
        consultation.id,
        {
          status,
          assignedAgronomistId: agronomistId || null,
          preferredDate,
        },
        profile,
      );
      toast.success(`Consultation updated · ${CONSULTATION_STATUS_LABELS[status].toLowerCase()}`);
      onSaved();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not update the consultation');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={!!consultation}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={consultation ? `${CONSULTATION_TYPE_LABELS[consultation.type]} · ${consultation.farmer_name}` : 'Consultation'}
      description={consultation ? `${consultation.village_name ?? '—'} · +91 ${consultation.farmer_phone} · requested ${formatDateTime(consultation.created_at)}` : undefined}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void save()}>
            Save changes
          </Button>
        </>
      }
    >
      {consultation ? (
        <div className="space-y-4">
          {banner ? <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-700">{banner}</div> : null}
          <div className="flex flex-wrap items-center gap-2">
            <ConsultationPill status={consultation.status} />
            {consultation.assigned_agronomist_name ? <Badge tone="purple">Assigned to {consultation.assigned_agronomist_name}</Badge> : <Badge tone="warning">Not assigned</Badge>}
          </div>
          <div className="rounded-xl border border-line bg-cream/50 px-4 py-3">
            <div className="mb-1 text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">Farmer's notes</div>
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{consultation.notes?.trim() || 'No notes provided.'}</p>
          </div>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Field label="Status" required>
              <Select value={status} onChange={(e) => setStatus(e.target.value as ConsultationStatus)}>
                {CONSULTATION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {CONSULTATION_STATUS_LABELS[s]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Preferred / scheduled date" required>
              <Input type="date" value={preferredDate} onChange={(e) => setPreferredDate(e.target.value)} />
            </Field>
            <Field label="Assigned agronomist" hint="Required when status is Scheduled." error={banner && status === 'scheduled' && !agronomistId ? banner : undefined}>
              <Select value={agronomistId} onChange={(e) => setAgronomistId(e.target.value)}>
                <option value="">Unassigned</option>
                {agronomists.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <p className="text-[11.5px] leading-relaxed text-ink-muted">
            Updating the status or date notifies the farmer in their app. Agronomists can also accept and complete consultations assigned to them from their mobile app.
          </p>
        </div>
      ) : null}
    </Dialog>
  );
}
