'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, Clock, LogIn, UserX } from 'lucide-react';
import {
  ROLE_LABELS,
  addDays,
  formatDate,
  formatTime,
  toDateKey,
  type AttendanceRow,
  type Role,
} from '@agriconnect/shared';
import { api } from '@/lib/api';
import { DataTable, type AdminColumn } from '@/components/data-table';
import { Avatar, Badge, Card, PageHeader, Select, StatCard, Tabs } from '@/components/ui';
import { RolePill } from '@/components/badges';

type RangeTab = 'today' | '7d' | '30d' | 'all';

export default function AttendancePage() {
  const [rangeTab, setRangeTab] = useState<RangeTab>('today');
  const [role, setRole] = useState<'all' | Role>('all');

  const attendance = useQuery({ queryKey: ['attendance', 'admin'], queryFn: () => api.attendance.listAttendanceRecords({}) });
  const users = useQuery({ queryKey: ['users', 'admin'], queryFn: () => api.admin.listUserProfiles() });

  const all = attendance.data ?? [];
  const today = toDateKey();
  const from = rangeTab === 'today' ? today : rangeTab === '7d' ? toDateKey(addDays(new Date(), -6)) : rangeTab === '30d' ? toDateKey(addDays(new Date(), -29)) : '';

  const filtered = useMemo(
    () =>
      all
        .filter((a) => (from ? a.date >= from : true))
        .filter((a) => (role === 'all' ? true : a.role === role))
        .sort((a, b) => b.date.localeCompare(a.date) || (b.check_in_at ?? '').localeCompare(a.check_in_at ?? '')),
    [all, from, role],
  );

  const fieldStaff = useMemo(() => (users.data ?? []).filter((u) => u.role === 'channel_partner' || u.role === 'agronomist'), [users.data]);
  const todayRows = useMemo(() => all.filter((a) => a.date === today), [all, today]);
  const checkedInToday = new Set(todayRows.filter((a) => a.check_in_at).map((a) => a.profile_id));
  const notCheckedIn = fieldStaff.filter((u) => u.is_active && !checkedInToday.has(u.id));
  const completedToday = todayRows.filter((a) => a.check_out_at).length;

  const columns = useMemo<AdminColumn<AttendanceRow>[]>(
    () => [
      {
        id: 'staff',
        header: 'Staff member',
        accessorFn: (a) => `${a.profile_name} ${ROLE_LABELS[a.role]} ${a.date}`,
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <Avatar name={row.original.profile_name} />
            <div>
              <div className="font-bold text-ink">{row.original.profile_name}</div>
              <div className="mt-0.5">
                <RolePill role={row.original.role} />
              </div>
            </div>
          </div>
        ),
      },
      { id: 'date', header: 'Date', accessorKey: 'date', cell: ({ row }) => <span className="whitespace-nowrap font-semibold text-ink">{formatDate(row.original.date)}</span> },
      {
        id: 'check_in',
        header: 'Check-in',
        accessorKey: 'check_in_at',
        cell: ({ row }) => <span className="whitespace-nowrap tabular-nums text-ink-soft">{formatTime(row.original.check_in_at)}</span>,
      },
      {
        id: 'check_out',
        header: 'Check-out',
        accessorKey: 'check_out_at',
        cell: ({ row }) => <span className="whitespace-nowrap tabular-nums text-ink-soft">{row.original.check_out_at ? formatTime(row.original.check_out_at) : '—'}</span>,
      },
      {
        id: 'duration',
        header: 'Duration',
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => {
          const a = row.original;
          if (!a.check_in_at || !a.check_out_at) return <span className="text-ink-muted">—</span>;
          const mins = Math.max(0, Math.round((new Date(a.check_out_at).getTime() - new Date(a.check_in_at).getTime()) / 60000));
          return (
            <span className="whitespace-nowrap font-semibold tabular-nums text-ink">
              {Math.floor(mins / 60)}h {String(mins % 60).padStart(2, '0')}m
            </span>
          );
        },
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => {
          const a = row.original;
          if (!a.check_in_at) return <Badge tone="danger">Absent</Badge>;
          return a.check_out_at ? <Badge tone="success" dot>Complete</Badge> : <Badge tone="warning" dot>Checked in</Badge>;
        },
      },
      {
        id: 'note',
        header: 'Note / location',
        enableSorting: false,
        accessorFn: (a) => a.note ?? '',
        cell: ({ row }) => (
          <span className="text-xs text-ink-muted">
            {row.original.note ?? '—'}
            {row.original.check_in_lat !== null && row.original.check_in_lat !== undefined ? (
              <span className="ml-1 tabular-nums">({Number(row.original.check_in_lat).toFixed(3)}, {Number(row.original.check_in_lng ?? 0).toFixed(3)})</span>
            ) : null}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <div>
      <PageHeader title="Attendance" description="Channel partners and agronomists mark daily check-in and check-out from their mobile apps. Use this register to follow up with anyone who hasn't checked in." />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Field staff" value={fieldStaff.length} hint={`${fieldStaff.filter((u) => u.is_active).length} active accounts`} icon={<CalendarCheck className="size-4" />} tone="green" />
        <StatCard label="Checked in today" value={checkedInToday.size} hint={`of ${fieldStaff.filter((u) => u.is_active).length} active field staff`} icon={<LogIn className="size-4" />} tone="blue" />
        <StatCard label="Completed today" value={completedToday} hint="Checked in and checked out" icon={<Clock className="size-4" />} tone="purple" />
        <StatCard label="Not checked in today" value={notCheckedIn.length} hint={notCheckedIn.length ? notCheckedIn.map((u) => u.full_name.split(' ')[0]).join(', ') : 'Everyone is in'} icon={<UserX className="size-4" />} tone={notCheckedIn.length ? 'amber' : 'green'} />
      </div>

      {notCheckedIn.length > 0 ? (
        <Card className="mb-4 p-4">
          <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-ink-muted">Follow up today · {formatDate(today)}</div>
          <div className="flex flex-wrap gap-2">
            {notCheckedIn.map((u) => (
              <div key={u.id} className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 dark:border-amber-800/60 dark:bg-amber-950/40">
                <Avatar name={u.full_name} size="sm" />
                <div>
                  <div className="text-xs font-bold text-ink">{u.full_name}</div>
                  <div className="text-[10.5px] text-ink-muted">{ROLE_LABELS[u.role]} · +91 {u.phone}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <Tabs
            value={rangeTab}
            onChange={setRangeTab}
            tabs={[
              { value: 'today', label: 'Today' },
              { value: '7d', label: 'Last 7 days' },
              { value: '30d', label: 'Last 30 days' },
              { value: 'all', label: 'All', count: all.length },
            ]}
          />
          <div className="w-48">
            <Select value={role} onChange={(e) => setRole(e.target.value as typeof role)} aria-label="Filter by role" className="h-9 text-xs">
              <option value="all">All roles</option>
              <option value="channel_partner">Channel partners</option>
              <option value="agronomist">Agronomists</option>
            </Select>
          </div>
        </div>
        <DataTable
          data={filtered}
          columns={columns}
          loading={attendance.isLoading}
          error={attendance.isError ? (attendance.error instanceof Error ? attendance.error.message : 'Could not load attendance') : null}
          onRetry={() => void attendance.refetch()}
          searchPlaceholder="Search staff member, date, note…"
          getRowId={(a) => a.id}
          initialPageSize={15}
          emptyTitle="No attendance records in this period"
          emptyMessage="Attendance is marked from the Channel Partner and agronomist mobile apps."
        />
      </Card>
    </div>
  );
}
