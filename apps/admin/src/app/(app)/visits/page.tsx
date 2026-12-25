'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarPlus, Eye, MapPin, MessageSquareText, Users } from 'lucide-react';
import {
  ROLE_LABELS,
  formatDate,
  formatDateTime,
  toDateKey,
  type VisitReportRow,
  type VisitScheduleRow,
} from '@agriconnect/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { DataTable, type AdminColumn } from '@/components/data-table';
import { Avatar, Badge, Button, Card, Dialog, Field, PageHeader, Select, StatCard, Tabs } from '@/components/ui';
import { VisitPill } from '@/components/badges';

export default function VisitsPage() {
  const queryClient = useQueryClient();
  const profile = useAuth((s) => s.profile);
  const [tab, setTab] = useState<'schedules' | 'reports'>('schedules');
  const [statusFilter, setStatusFilter] = useState<'all' | 'planned' | 'completed' | 'missed'>('all');
  const [agroFilter, setAgroFilter] = useState('');
  const [genFor, setGenFor] = useState('');
  const [generating, setGenerating] = useState(false);
  const [reportDetail, setReportDetail] = useState<VisitReportRow | null>(null);

  const schedules = useQuery({ queryKey: ['visits', 'admin', 'schedules'], queryFn: () => api.visits.listVisitSchedules({ limit: 500 }) });
  const reports = useQuery({ queryKey: ['visits', 'admin', 'reports'], queryFn: () => api.visits.listVisitReports({ limit: 200 }) });
  const users = useQuery({ queryKey: ['users', 'admin'], queryFn: () => api.admin.listUserProfiles() });

  const agronomists = useMemo(() => (users.data ?? []).filter((u) => u.role === 'agronomist'), [users.data]);
  const today = toDateKey();
  const allSchedules = schedules.data ?? [];
  const allReports = reports.data ?? [];

  const filteredSchedules = useMemo(
    () =>
      allSchedules
        .filter((s) => (statusFilter === 'all' ? true : s.status === statusFilter))
        .filter((s) => (agroFilter ? s.profile_id === agroFilter : true))
        .sort((a, b) => (statusFilter === 'completed' ? b.scheduled_date.localeCompare(a.scheduled_date) : a.scheduled_date.localeCompare(b.scheduled_date))),
    [allSchedules, statusFilter, agroFilter],
  );

  const filteredReports = useMemo(() => allReports.filter((r) => (agroFilter ? r.profile_id === agroFilter : true)), [allReports, agroFilter]);

  const generate = async () => {
    if (!genFor) {
      toast.error('Select an agronomist first');
      return;
    }
    setGenerating(true);
    try {
      const count = await api.visits.generateVisitTimetableByAgronomistId(genFor, 14);
      toast.success(count > 0 ? `${count} village visits scheduled for the next 14 days (1 village per day)` : 'The timetable is already up to date');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['visits'], refetchType: 'active' }),
        queryClient.invalidateQueries({ queryKey: ['admin'], refetchType: 'active' }),
      ]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not generate the timetable');
    } finally {
      setGenerating(false);
    }
  };

  const todaySchedules = allSchedules.filter((s) => s.scheduled_date === today);
  const upcomingCount = allSchedules.filter((s) => s.status === 'planned' && s.scheduled_date >= today).length;
  const completedCount = allSchedules.filter((s) => s.status === 'completed').length;
  const farmersContacted = allReports.reduce((s, r) => s + r.farmers_contacted, 0);

  const scheduleColumns = useMemo<AdminColumn<VisitScheduleRow>[]>(
    () => [
      {
        id: 'date',
        header: 'Date',
        accessorKey: 'scheduled_date',
        cell: ({ row }) => (
          <div className="whitespace-nowrap">
            <div className="font-bold text-ink">{formatDate(row.original.scheduled_date)}</div>
            {row.original.scheduled_date === today ? <Badge tone="success" className="mt-1">Today</Badge> : null}
          </div>
        ),
      },
      {
        id: 'village',
        header: 'Village',
        accessorFn: (s) => `${s.village?.name ?? ''} ${s.village?.taluka ?? ''} ${s.village?.district ?? ''}`,
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-ink">{row.original.village?.name ?? '—'}</div>
            <div className="text-[11px] text-ink-muted">{row.original.village ? `${row.original.village.taluka}, ${row.original.village.district} · ${row.original.village.pincode}` : ''}</div>
          </div>
        ),
      },
      {
        id: 'staff',
        header: 'Assigned to',
        accessorFn: (s) => `${s.profile_name} ${ROLE_LABELS[s.role]}`,
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <Avatar name={row.original.profile_name} size="sm" />
            <div>
              <div className="font-semibold text-ink">{row.original.profile_name}</div>
              <div className="text-[11px] text-ink-muted">{ROLE_LABELS[row.original.role]}</div>
            </div>
          </div>
        ),
      },
      { id: 'status', header: 'Status', accessorKey: 'status', cell: ({ row }) => <VisitPill status={row.original.status} /> },
      {
        id: 'report',
        header: 'Report',
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => {
          if (!row.original.has_report) return <span className="text-[11px] text-ink-muted">Not submitted</span>;
          const report = allReports.find((r) => r.profile_id === row.original.profile_id && r.village_id === row.original.village_id && r.visit_date === row.original.scheduled_date);
          return report ? (
            <Button variant="outline" size="sm" onClick={() => setReportDetail(report)}>
              <Eye className="size-3.5" /> View report
            </Button>
          ) : (
            <Badge tone="success">Submitted</Badge>
          );
        },
      },
    ],
    [allReports, today],
  );

  const reportColumns = useMemo<AdminColumn<VisitReportRow>[]>(
    () => [
      {
        id: 'visit',
        header: 'Visit',
        accessorFn: (r) => `${r.visit_date} ${r.village_name} ${r.profile_name}`,
        cell: ({ row }) => (
          <div>
            <div className="font-bold text-ink">{row.original.village_name}</div>
            <div className="text-[11px] text-ink-muted">{formatDate(row.original.visit_date)}</div>
          </div>
        ),
      },
      {
        id: 'staff',
        header: 'Submitted by',
        accessorFn: (r) => `${r.profile_name} ${ROLE_LABELS[r.profile_role]}`,
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-ink">{row.original.profile_name}</div>
            <div className="text-[11px] text-ink-muted">{ROLE_LABELS[row.original.profile_role]}</div>
          </div>
        ),
      },
      {
        id: 'contacted',
        header: 'Farmers met',
        accessorKey: 'farmers_contacted',
        cell: ({ row }) => <span className="font-bold tabular-nums text-ink">{row.original.farmers_contacted}</span>,
      },
      {
        id: 'registrations',
        header: 'New farmers',
        accessorKey: 'new_registrations',
        cell: ({ row }) => <span className="tabular-nums">{row.original.new_registrations}</span>,
      },
      {
        id: 'orders',
        header: 'Orders',
        accessorKey: 'orders_generated',
        cell: ({ row }) => <span className="font-bold tabular-nums text-agri-700">{row.original.orders_generated}</span>,
      },
      {
        id: 'discussed',
        header: 'Products discussed',
        accessorKey: 'product_discussions',
        enableSorting: false,
        cell: ({ row }) => <span className="line-clamp-2 block max-w-[240px] text-xs text-ink-soft">{row.original.product_discussions ?? '—'}</span>,
      },
      {
        id: 'photos',
        header: 'Photos',
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => <Badge tone={row.original.photo_urls.length ? 'info' : 'neutral'}>{row.original.photo_urls.length}</Badge>,
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => (
          <Button variant="outline" size="sm" onClick={() => setReportDetail(row.original)}>
            <Eye className="size-3.5" /> Details
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <div>
      <PageHeader
        title="Field visits"
        description="Agronomists follow a 1-village-per-day timetable across their assigned villages (max 6). Every completed visit includes a structured report."
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Visits scheduled today" value={todaySchedules.length} hint={todaySchedules.length ? todaySchedules.map((s) => s.village?.name ?? '—').join(', ') : 'No visits planned today'} icon={<MapPin className="size-4" />} tone="green" />
        <StatCard label="Upcoming planned" value={upcomingCount} hint="From today onwards" tone="blue" />
        <StatCard label="Completed visits" value={completedCount} hint={`${allReports.length} reports submitted`} tone="purple" />
        <StatCard label="Farmers contacted" value={farmersContacted} hint="Across all visit reports" icon={<Users className="size-4" />} tone="amber" />
      </div>

      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-64">
            <Field label="Agronomist (filter & timetable)" className="mb-0">
              <Select value={agroFilter} onChange={(e) => { setAgroFilter(e.target.value); if (e.target.value) setGenFor(e.target.value); }}>
                <option value="">All agronomists</option>
                {agronomists.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.full_name} · {(a.villages ?? []).length} village{(a.villages ?? []).length === 1 ? '' : 's'}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="w-56">
            <Field label="Generate timetable for" className="mb-0">
              <Select value={genFor} onChange={(e) => setGenFor(e.target.value)}>
                <option value="">Select agronomist</option>
                {agronomists.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.full_name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Button variant="secondary" loading={generating} onClick={() => void generate()} disabled={!genFor && !profile}>
            <CalendarPlus className="size-4" /> Generate next 14 days
          </Button>
          <span className="pb-2.5 text-[11px] leading-relaxed text-ink-muted">Rotates through the agronomist's villages, one village per day, without duplicating existing planned visits.</span>
        </div>
      </Card>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'schedules', label: 'Timetable', count: allSchedules.length },
          { value: 'reports', label: 'Visit reports', count: allReports.length },
        ]}
        className="mb-4"
      />

      {tab === 'schedules' ? (
        <Card>
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
            {(['all', 'planned', 'completed', 'missed'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition-colors ${statusFilter === s ? 'bg-primary-button text-on-primary' : 'bg-cream-dark text-ink-soft hover:bg-agri-100'}`}
              >
                {s === 'all' ? 'All' : s}
                <span className="ml-1.5 opacity-70">{s === 'all' ? allSchedules.length : allSchedules.filter((x) => x.status === s).length}</span>
              </button>
            ))}
          </div>
          <DataTable
            data={filteredSchedules}
            columns={scheduleColumns}
            loading={schedules.isLoading}
            error={schedules.isError ? (schedules.error instanceof Error ? schedules.error.message : 'Could not load schedules') : null}
            onRetry={() => void schedules.refetch()}
            searchPlaceholder="Search village, agronomist, date…"
            getRowId={(s) => s.id}
            initialPageSize={15}
            emptyTitle="No visits in this view"
            emptyMessage="Generate a timetable for an agronomist to schedule one village per day."
          />
        </Card>
      ) : (
        <Card>
          <DataTable
            data={filteredReports}
            columns={reportColumns}
            loading={reports.isLoading}
            error={reports.isError ? (reports.error instanceof Error ? reports.error.message : 'Could not load reports') : null}
            onRetry={() => void reports.refetch()}
            searchPlaceholder="Search village, staff, products, feedback…"
            getRowId={(r) => r.id}
            initialPageSize={10}
            emptyTitle="No visit reports yet"
            emptyMessage="Reports appear when agronomists or Channel Partners complete a scheduled visit in their app."
          />
        </Card>
      )}

      <Dialog
        open={!!reportDetail}
        onOpenChange={(o) => {
          if (!o) setReportDetail(null);
        }}
        title={reportDetail ? `Visit report · ${reportDetail.village_name}` : 'Visit report'}
        description={reportDetail ? `${formatDate(reportDetail.visit_date)} · submitted by ${reportDetail.profile_name} (${ROLE_LABELS[reportDetail.profile_role]})` : undefined}
        size="lg"
        footer={
          <Button variant="outline" onClick={() => setReportDetail(null)}>
            Close
          </Button>
        }
      >
        {reportDetail ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-line bg-cream/50 p-3 text-center">
              <div>
                <div className="text-[10.5px] font-bold uppercase tracking-wide text-ink-muted">Farmers contacted</div>
                <div className="text-xl font-extrabold text-ink">{reportDetail.farmers_contacted}</div>
              </div>
              <div>
                <div className="text-[10.5px] font-bold uppercase tracking-wide text-ink-muted">New registrations</div>
                <div className="text-xl font-extrabold text-ink">{reportDetail.new_registrations}</div>
              </div>
              <div>
                <div className="text-[10.5px] font-bold uppercase tracking-wide text-ink-muted">Orders generated</div>
                <div className="text-xl font-extrabold text-agri-700">{reportDetail.orders_generated}</div>
              </div>
            </div>
            <ReportBlock title="Products discussed" value={reportDetail.product_discussions} />
            <ReportBlock title="Farmer feedback" value={reportDetail.feedback} />
            <ReportBlock title="Issues or problems noticed" value={reportDetail.issues} />
            <div>
              <div className="mb-1.5 text-xs font-extrabold uppercase tracking-wider text-ink-muted">Photos ({reportDetail.photo_urls.length})</div>
              {reportDetail.photo_urls.length === 0 ? (
                <p className="text-xs text-ink-muted">No photos attached.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {reportDetail.photo_urls.map((url, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={`${url}-${i}`} src={url} alt={`Visit photo ${i + 1}`} className="aspect-[4/3] w-full rounded-xl border border-line object-cover" />
                  ))}
                </div>
              )}
            </div>
            <p className="text-[11px] text-ink-muted">Report submitted {formatDateTime(reportDetail.created_at)}.</p>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}

function ReportBlock({ title, value }: { title: string; value: string | null }) {
  return (
    <div>
      <div className="mb-1 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-ink-muted">
        <MessageSquareText className="size-3.5" /> {title}
      </div>
      <div className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm leading-relaxed text-ink-soft">{value?.trim() ? value : '—'}</div>
    </div>
  );
}
