'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, HelpCircle, MessageSquareReply, PlayCircle, Timer } from 'lucide-react';
import { formatDateTime, timeAgo, type QueryRow, type QueryStatus } from '@agriconnect/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { DataTable, type AdminColumn } from '@/components/data-table';
import { Avatar, Badge, Button, Card, Dialog, EmptyState, Field, PageHeader, StatCard, Tabs, Textarea } from '@/components/ui';
import { QueryPill } from '@/components/badges';

export default function QueriesPage() {
  const queryClient = useQueryClient();
  const profile = useAuth((s) => s.profile);
  const [tab, setTab] = useState<QueryStatus | 'all'>('open');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const queries = useQuery({
    queryKey: ['queries', 'admin'],
    queryFn: () => api.queries.listFarmerQueries({ profile: profile! }),
    enabled: !!profile,
  });

  const all = queries.data ?? [];
  const filtered = useMemo(() => (tab === 'all' ? all : all.filter((q) => q.status === tab)), [all, tab]);
  const selected = all.find((q) => q.id === selectedId) ?? null;

  const counts = useMemo(
    () => ({
      all: all.length,
      open: all.filter((q) => q.status === 'open').length,
      in_progress: all.filter((q) => q.status === 'in_progress').length,
      resolved: all.filter((q) => q.status === 'resolved').length,
    }),
    [all],
  );

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['queries'], refetchType: 'active' }),
      queryClient.invalidateQueries({ queryKey: ['admin'], refetchType: 'active' }),
      queryClient.invalidateQueries({ queryKey: ['reports'], refetchType: 'active' }),
    ]);
  };

  const start = async (q: QueryRow) => {
    if (!profile) return;
    setBusy('start');
    try {
      await api.queries.markQueryInProgressById(q.id, profile);
      toast.success('Query marked in progress · farmer notified');
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not start the query');
    } finally {
      setBusy(null);
    }
  };

  const resolve = async (q: QueryRow) => {
    if (!profile) return;
    if (note.trim().length < 5) {
      setError('Add a resolution note of at least 5 characters');
      return;
    }
    setError(null);
    setBusy('resolve');
    try {
      await api.queries.resolveQueryById(q.id, note.trim(), profile);
      toast.success('Query resolved · farmer notified');
      setNote('');
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not resolve the query');
    } finally {
      setBusy(null);
    }
  };

  const columns = useMemo<AdminColumn<QueryRow>[]>(
    () => [
      {
        id: 'subject',
        header: 'Question',
        accessorFn: (q) => `${q.subject} ${q.description} ${q.farmer_name} ${q.village_name ?? ''}`,
        cell: ({ row }) => (
          <div className="max-w-[380px]">
            <div className="font-bold text-ink">{row.original.subject}</div>
            <div className="line-clamp-1 text-[11.5px] text-ink-muted">{row.original.description}</div>
          </div>
        ),
      },
      {
        id: 'farmer',
        header: 'Farmer',
        accessorFn: (q) => `${q.farmer_name} ${q.farmer_phone}`,
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <Avatar name={row.original.farmer_name} size="sm" />
            <div>
              <div className="font-semibold text-ink">{row.original.farmer_name}</div>
              <div className="text-[11px] text-ink-muted">{row.original.village_name ?? '—'} · +91 {row.original.farmer_phone}</div>
            </div>
          </div>
        ),
      },
      { id: 'status', header: 'Status', accessorKey: 'status', cell: ({ row }) => <QueryPill status={row.original.status} /> },
      {
        id: 'age',
        header: 'Raised',
        accessorKey: 'created_at',
        cell: ({ row }) => (
          <div className="whitespace-nowrap">
            <div className="text-xs font-semibold text-ink-soft">{timeAgo(row.original.created_at)}</div>
            <div className="text-[11px] text-ink-muted">{formatDateTime(row.original.created_at)}</div>
          </div>
        ),
      },
      {
        id: 'resolved',
        header: 'Resolved by',
        accessorFn: (q) => q.resolved_by_name ?? '',
        cell: ({ row }) => <span className="text-xs text-ink-soft">{row.original.resolved_by_name ?? '—'}</span>,
      },
    ],
    [],
  );

  return (
    <div>
      <PageHeader title="Farmer queries" description="Questions raised from the Agri Connect mobile app. Channel partners and agronomists covering the farmer's village can respond; admins can resolve any query." />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <StatCard label="Open" value={counts.open} hint="Waiting for a first response" icon={<HelpCircle className="size-4" />} tone="red" />
        <StatCard label="In progress" value={counts.in_progress} hint="A field team member is working on it" icon={<Timer className="size-4" />} tone="amber" />
        <StatCard label="Resolved" value={counts.resolved} hint="Answer shared with the farmer" icon={<CheckCircle2 className="size-4" />} tone="green" />
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <Tabs
            value={tab}
            onChange={(t) => setTab(t)}
            tabs={[
              { value: 'open', label: 'Open', count: counts.open },
              { value: 'in_progress', label: 'In progress', count: counts.in_progress },
              { value: 'resolved', label: 'Resolved', count: counts.resolved },
              { value: 'all', label: 'All', count: counts.all },
            ]}
          />
          <span className="text-[11px] font-semibold text-ink-muted">Click a row to read the full question and respond</span>
        </div>
        <DataTable
          data={filtered}
          columns={columns}
          loading={queries.isLoading}
          error={queries.isError ? (queries.error instanceof Error ? queries.error.message : 'Could not load queries') : null}
          onRetry={() => void queries.refetch()}
          searchPlaceholder="Search subject, farmer, village, phone…"
          getRowId={(q) => q.id}
          onRowClick={(q) => {
            setSelectedId(q.id);
            setNote('');
            setError(null);
          }}
          emptyTitle={tab === 'open' ? 'No open queries' : 'Nothing in this view'}
          emptyMessage={tab === 'open' ? 'Every farmer question has been picked up. 🎉' : 'Try another status tab.'}
        />
      </Card>

      <Dialog
        open={!!selected}
        onOpenChange={(o) => {
          if (!o) {
            setSelectedId(null);
            setNote('');
            setError(null);
          }
        }}
        title={selected ? selected.subject : 'Query'}
        description={selected ? `${selected.farmer_name} · ${selected.village_name ?? '—'} · +91 ${selected.farmer_phone} · asked ${timeAgo(selected.created_at)}` : undefined}
        size="lg"
        footer={
          selected ? (
            <Button
              variant="outline"
              onClick={() => {
                setSelectedId(null);
                setNote('');
                setError(null);
              }}
            >
              Close
            </Button>
          ) : undefined
        }
      >
        {selected ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <QueryPill status={selected.status} />
              <Badge tone="neutral">Raised {formatDateTime(selected.created_at)}</Badge>
            </div>

            <div className="rounded-xl border border-line bg-cream/50 px-4 py-3">
              <div className="mb-1 text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">Question</div>
              <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{selected.description}</p>
            </div>

            {selected.status !== 'resolved' ? (
              <div className="space-y-3 rounded-xl border border-line p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-ink">
                  <MessageSquareReply className="size-4 text-agri-600" /> Respond to the farmer
                </div>
                {selected.status === 'open' ? (
                  <Button variant="secondary" size="sm" loading={busy === 'start'} onClick={() => void start(selected)}>
                    <PlayCircle className="size-3.5" /> Mark in progress
                  </Button>
                ) : null}
                <Field label="Resolution note (shown to the farmer)" required error={error ?? undefined} className="mb-0">
                  <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Diagnosis, recommended product, dose and application steps…" />
                </Field>
                <Button loading={busy === 'resolve'} onClick={() => void resolve(selected)}>
                  <CheckCircle2 className="size-4" /> Mark as resolved
                </Button>
              </div>
            ) : (
              <div className="rounded-xl border border-agri-200 bg-agri-50 px-4 py-3">
                <div className="mb-1 text-[11px] font-extrabold uppercase tracking-wider text-agri-700">
                  Resolved by {selected.resolved_by_name ?? 'team'}
                </div>
                <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{selected.resolution_note ?? '—'}</p>
              </div>
            )}
          </div>
        ) : (
          <EmptyState title="Query not found" />
        )}
      </Dialog>
    </div>
  );
}
