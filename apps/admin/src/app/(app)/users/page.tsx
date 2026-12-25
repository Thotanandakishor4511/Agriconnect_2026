'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { KeyRound, MapPin, Pencil, Power, UserPlus } from 'lucide-react';
import {
  MAX_VILLAGES_PER_AGRONOMIST,
  ROLE_LABELS,
  adminUserSchema,
  isValidPhone,
  type Profile,
  type Role,
  type UserRow,
  type VillageRow,
} from '@agriconnect/shared';
import { api } from '@/lib/api';
import { DataTable, type AdminColumn } from '@/components/data-table';
import { Avatar, Badge, Button, Card, Checkbox, Dialog, Field, Input, PageHeader, Select, Tabs } from '@/components/ui';
import { RolePill } from '@/components/badges';

type RoleTab = 'all' | Role;

export default function UsersPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<RoleTab>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [editUser, setEditUser] = useState<UserRow | null>(null);
  const [villagesUser, setVillagesUser] = useState<UserRow | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const users = useQuery({ queryKey: ['users', 'admin'], queryFn: () => api.admin.listUserProfiles() });
  const villages = useQuery({ queryKey: ['villages', 'admin'], queryFn: () => api.locations.listVillages() });

  const all = users.data ?? [];
  const filtered = useMemo(() => (tab === 'all' ? all : all.filter((u) => u.role === tab)), [all, tab]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: all.length };
    for (const u of all) c[u.role] = (c[u.role] ?? 0) + 1;
    return c;
  }, [all]);

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['users'], refetchType: 'active' }),
      queryClient.invalidateQueries({ queryKey: ['villages'], refetchType: 'active' }),
      queryClient.invalidateQueries({ queryKey: ['admin'], refetchType: 'active' }),
      queryClient.invalidateQueries({ queryKey: ['reports'], refetchType: 'active' }),
    ]);
  };

  const toggleActive = async (u: UserRow) => {
    setTogglingId(u.id);
    try {
      await api.admin.updateUserActiveStatusById(u.id, !u.is_active);
      toast.success(u.is_active ? `${u.full_name} deactivated` : `${u.full_name} reactivated`);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update the account');
    } finally {
      setTogglingId(null);
    }
  };

  const columns = useMemo<AdminColumn<UserRow>[]>(
    () => [
      {
        id: 'name',
        header: 'User',
        accessorFn: (u) => `${u.full_name} ${u.email ?? ''} ${u.phone}`,
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <Avatar name={row.original.full_name} />
            <div className="min-w-0">
              <div className="truncate font-bold text-ink">{row.original.full_name}</div>
              <div className="truncate text-[11px] text-ink-muted">{row.original.email ?? 'No email'}</div>
            </div>
          </div>
        ),
      },
      { id: 'role', header: 'Role', accessorKey: 'role', cell: ({ row }) => <RolePill role={row.original.role} /> },
      {
        id: 'phone',
        header: 'Mobile',
        accessorKey: 'phone',
        cell: ({ row }) => <span className="tabular-nums text-ink-soft">+91 {row.original.phone}</span>,
      },
      {
        id: 'villages',
        header: 'Villages / coverage',
        enableSorting: false,
        accessorFn: (u) => u.villages.map((v) => v.name).join(', ') || '',
        cell: ({ row }) => {
          const u = row.original;
          if (u.role === 'farmer') return <span className="text-[11px] text-ink-muted">{u.meta ?? 'Farmer account'}</span>;
          if (u.role === 'admin') return <span className="text-[11px] text-ink-muted">Full branch access</span>;
          if (u.role === 'channel_partner') {
            return u.villages.length === 0 ? (
              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">No villages mapped</span>
            ) : (
              <div className="flex max-w-[280px] flex-wrap gap-1">
                {u.villages.slice(0, 4).map((v) => (
                  <span key={v.id} className="rounded-md bg-cream-dark px-1.5 py-0.5 text-[10.5px] font-semibold text-ink-soft">
                    {v.name}
                  </span>
                ))}
                {u.villages.length > 4 ? <span className="text-[10.5px] font-bold text-ink-muted">+{u.villages.length - 4}</span> : null}
              </div>
            );
          }
          return (
            <div className="flex max-w-[280px] flex-wrap items-center gap-1">
              {u.villages.length === 0 ? (
                <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">No villages assigned</span>
              ) : (
                u.villages.map((v) => (
                  <span key={v.id} className="rounded-md bg-violet-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-violet-700 dark:bg-violet-950/50 dark:text-violet-300">
                    {v.name}
                  </span>
                ))
              )}
              <span className="text-[10.5px] font-bold text-ink-muted">({u.villages.length}/{MAX_VILLAGES_PER_AGRONOMIST})</span>
            </div>
          );
        },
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
        header: 'Actions',
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => {
          const u = row.original;
          return (
            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="sm" onClick={() => setEditUser(u)}>
                <Pencil className="size-3.5" /> Edit
              </Button>
              {u.role === 'agronomist' ? (
                <Button variant="outline" size="sm" onClick={() => setVillagesUser(u)}>
                  <MapPin className="size-3.5" /> Villages
                </Button>
              ) : null}
              {u.role !== 'admin' ? (
                <Button
                  variant={u.is_active ? 'dangerOutline' : 'secondary'}
                  size="sm"
                  loading={togglingId === u.id}
                  onClick={() => void toggleActive(u)}
                >
                  <Power className="size-3.5" /> {u.is_active ? 'Deactivate' : 'Activate'}
                </Button>
              ) : null}
            </div>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [togglingId, all],
  );

  return (
    <div>
      <PageHeader
        title="Team & users"
        description="Admins, Channel Partners, agronomists and farmers. Farmers self-register from the app; staff accounts are created here."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <UserPlus className="size-4" /> Add staff user
          </Button>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'all', label: 'All', count: counts.all ?? 0 },
              { value: 'admin', label: 'Admins', count: counts.admin ?? 0 },
              { value: 'channel_partner', label: 'Channel partners', count: counts.channel_partner ?? 0 },
              { value: 'agronomist', label: 'Agronomists', count: counts.agronomist ?? 0 },
              { value: 'farmer', label: 'Farmers', count: counts.farmer ?? 0 },
            ]}
          />
          <span className="text-[11px] font-semibold text-ink-muted">
            New staff sign in with the email and initial password you set
          </span>
        </div>
        <DataTable
          data={filtered}
          columns={columns}
          loading={users.isLoading}
          error={users.isError ? (users.error instanceof Error ? users.error.message : 'Could not load users') : null}
          onRetry={() => void users.refetch()}
          searchPlaceholder="Search name, email, phone, village…"
          getRowId={(u) => u.id}
          emptyTitle="No users in this role"
        />
      </Card>

      <UserFormDialog
        key={createOpen ? 'create-open' : 'create-closed'}
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        villages={villages.data ?? []}
        onSaved={() => {
          setCreateOpen(false);
          void refresh();
        }}
      />
      <UserFormDialog
        key={editUser ? `edit-${editUser.id}` : 'edit-closed'}
        open={!!editUser}
        user={editUser ?? undefined}
        onClose={() => setEditUser(null)}
        villages={villages.data ?? []}
        onSaved={() => {
          setEditUser(null);
          void refresh();
        }}
      />
      <AgronomistVillagesDialog
        key={villagesUser ? `villages-${villagesUser.id}` : 'villages-closed'}
        user={villagesUser}
        villages={villages.data ?? []}
        onClose={() => setVillagesUser(null)}
        onSaved={() => {
          setVillagesUser(null);
          void refresh();
        }}
      />
    </div>
  );
}

/* ─────────────────────────── Create / edit user ─────────────────────────── */

function UserFormDialog({
  open,
  user,
  villages,
  onClose,
  onSaved,
}: {
  open: boolean;
  user?: UserRow;
  villages: VillageRow[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const editing = !!user;
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [role, setRole] = useState<'channel_partner' | 'agronomist'>(user?.role === 'agronomist' ? 'agronomist' : 'channel_partner');
  const [password, setPassword] = useState('');
  const [villageIds, setVillageIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const toggleVillage = (id: string) => {
    setVillageIds((prev) => {
      if (prev.includes(id)) return prev.filter((v) => v !== id);
      if (prev.length >= MAX_VILLAGES_PER_AGRONOMIST) {
        toast.error(`An agronomist can cover at most ${MAX_VILLAGES_PER_AGRONOMIST} villages`);
        return prev;
      }
      return [...prev, id];
    });
  };

  const submit = async () => {
    setBanner(null);
    // The Edge Function validates and provisions the account; keep client-side
    // checks for fast feedback (password min length is enforced by the schema).
    if (editing && user) {
      if (fullName.trim().length < 3) {
        setErrors({ full_name: 'Full name must be at least 3 characters' });
        return;
      }
      if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) {
        setErrors({ email: 'Enter a valid email address' });
        return;
      }
      if (!isValidPhone(phone)) {
        setErrors({ phone: 'Enter a valid 10-digit Indian mobile number' });
        return;
      }
      setErrors({});
      setBusy(true);
      try {
        await api.admin.updateUserProfileById(user.id, { full_name: fullName.trim(), email: email.trim() || undefined, phone: phone.trim() });
        toast.success('User updated');
        onSaved();
      } catch (e) {
        setBanner(e instanceof Error ? e.message : 'Could not update the user');
      } finally {
        setBusy(false);
      }
      return;
    }

    const parsed = adminUserSchema.safeParse({ full_name: fullName, email, phone, role, password });
    if (!parsed.success) {
      const map: Record<string, string> = {};
      for (const issue of parsed.error.issues) map[String(issue.path[0])] = issue.message;
      setErrors(map);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const created = await api.admin.createStaffUser({
        full_name: parsed.data.full_name,
        email: parsed.data.email,
        phone: parsed.data.phone,
        role: parsed.data.role,
        password: parsed.data.password,
        village_ids: parsed.data.role === 'agronomist' ? villageIds : undefined,
      });
      toast.success(`${ROLE_LABELS[created.role]} account created for ${created.full_name}`);
      onSaved();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not create the user');
    } finally {
      setBusy(false);
    }
  };

  const activeVillages = villages.filter((v) => v.is_active);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={editing ? `Edit ${user?.full_name}` : 'Add staff user'}
      description={
        editing
          ? 'Update basic profile details. Villages for agronomists are managed separately.'
          : 'Channel Partners and agronomists can sign in immediately with the email and password you set here.'
      }
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            {editing ? 'Save changes' : 'Create user'}
          </Button>
        </>
      }
    >
      {banner ? <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">{banner}</div> : null}
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="Full name" required error={errors.full_name} className="sm:col-span-2">
          <Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Kavita Deshmukh" error={errors.full_name} autoFocus />
        </Field>
        <Field label="Work email" required error={errors.email}>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" error={errors.email} />
        </Field>
        <Field label="Mobile number" required error={errors.phone}>
          <Input value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))} placeholder="10-digit mobile" error={errors.phone} inputMode="numeric" />
        </Field>
        {!editing ? (
          <>
            <Field label="Role" required error={errors.role}>
              <Select value={role} onChange={(e) => setRole(e.target.value as 'channel_partner' | 'agronomist')}>
                <option value="channel_partner">Channel Partner — sells & delivers in mapped villages</option>
                <option value="agronomist">Agronomist — advises up to 6 villages</option>
              </Select>
            </Field>
            <Field label="Initial password" required error={errors.password} hint="Share this with the staff member. Minimum 6 characters.">
              <Input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minimum 6 characters" error={errors.password} autoComplete="new-password" />
            </Field>
          </>
        ) : (
          <Field label="Role" hint="Role cannot be changed after creation.">
            <Input value={ROLE_LABELS[user?.role ?? 'farmer']} disabled />
          </Field>
        )}
      </div>

      {!editing && role === 'agronomist' ? (
        <div className="mt-1">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-soft">
              Villages to supervise <span className="text-ink-muted">({villageIds.length}/{MAX_VILLAGES_PER_AGRONOMIST} selected)</span>
            </span>
            <span className="text-[11px] text-ink-muted">Optional — can be assigned later</span>
          </div>
          <div className="grid max-h-56 gap-2 overflow-y-auto rounded-xl border border-line bg-cream/50 p-2 scrollbar-thin sm:grid-cols-2">
            {activeVillages.map((v) => {
              const checked = villageIds.includes(v.id);
              const disabled = !checked && villageIds.length >= MAX_VILLAGES_PER_AGRONOMIST;
              return (
                <Checkbox
                  key={v.id}
                  checked={checked}
                  disabled={disabled}
                  onChange={() => toggleVillage(v.id)}
                  label={
                    <span>
                      <span className="font-bold text-ink">{v.name}</span>
                      <span className="block text-[11px] text-ink-muted">
                        {v.taluka}, {v.district}
                        {v.channel_partner ? ` · Channel Partner: ${v.channel_partner.full_name}` : ''}
                      </span>
                    </span>
                  }
                />
              );
            })}
          </div>
        </div>
      ) : null}

      {!editing ? (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-line bg-cream/60 px-3 py-2.5 text-[12px] leading-relaxed text-ink-muted">
          <KeyRound className="mt-0.5 size-3.5 shrink-0 text-agri-600" />
          New staff sign in on their mobile app with this email and password. Channel Partners are auto-linked to farmers registering in their assigned villages.
        </div>
      ) : null}
    </Dialog>
  );
}

/* ─────────────────────────── Agronomist villages ─────────────────────────── */

function AgronomistVillagesDialog({
  user,
  villages,
  onClose,
  onSaved,
}: {
  user: UserRow | null;
  villages: VillageRow[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [selected, setSelected] = useState<string[]>(user?.villages.map((v) => v.id) ?? []);
  const [busy, setBusy] = useState(false);

  const toggle = (id: string) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((v) => v !== id);
      if (prev.length >= MAX_VILLAGES_PER_AGRONOMIST) {
        toast.error(`Maximum ${MAX_VILLAGES_PER_AGRONOMIST} villages per agronomist`);
        return prev;
      }
      return [...prev, id];
    });
  };

  const save = async () => {
    if (!user) return;
    setBusy(true);
    try {
      await api.admin.assignVillagesToAgronomistById(user.id, selected);
      toast.success(`Villages updated for ${user.full_name}. Visit timetable regenerated.`);
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update villages');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={!!user}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={`Villages for ${user?.full_name ?? ''}`}
      description={`Choose up to ${MAX_VILLAGES_PER_AGRONOMIST} villages. The 1-village-per-day visit timetable regenerates automatically.`}
      size="lg"
      footer={
        <>
          <span className="mr-auto text-xs font-semibold text-ink-muted">
            {selected.length} of {MAX_VILLAGES_PER_AGRONOMIST} selected
          </span>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void save()}>
            Save villages
          </Button>
        </>
      }
    >
      <div className="grid gap-2 sm:grid-cols-2">
        {villages.map((v) => {
          const checked = selected.includes(v.id);
          const disabled = !v.is_active || (!checked && selected.length >= MAX_VILLAGES_PER_AGRONOMIST);
          return (
            <Checkbox
              key={v.id}
              checked={checked}
              disabled={disabled}
              onChange={() => toggle(v.id)}
              label={
                <span>
                  <span className="font-bold text-ink">{v.name}</span>
                  {!v.is_active ? <span className="ml-1.5 text-[10px] font-bold uppercase text-red-600">Inactive</span> : null}
                  <span className="block text-[11px] text-ink-muted">
                    {v.taluka}, {v.district} · {v.farmers_count} farmer{v.farmers_count === 1 ? '' : 's'}
                    {v.channel_partner ? ` · Channel Partner: ${v.channel_partner.full_name}` : ''}
                  </span>
                </span>
              }
            />
          );
        })}
      </div>
    </Dialog>
  );
}
