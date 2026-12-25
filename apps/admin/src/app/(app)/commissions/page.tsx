'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, IndianRupee, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  COMMISSION_ROLES,
  COMMISSION_STATUSES,
  COMMISSION_STATUS_LABELS,
  RATE_TYPES,
  REPORT_RANGES,
  REPORT_RANGE_LABELS,
  ROLE_LABELS,
  commissionRuleSchema,
  formatCommissionRate,
  formatCurrency,
  formatDate,
  type CommissionEntryView,
  type CommissionRole,
  type CommissionRule,
  type CommissionStatus,
  type ReportRange,
} from '@agriconnect/shared';
import { api } from '@/lib/api';
import { DataTable, type AdminColumn } from '@/components/data-table';
import { Badge, Button, Card, Dialog, Field, Input, PageHeader, Select, StatCard, Tabs } from '@/components/ui';
import { CommissionPill } from '@/components/badges';

export default function CommissionsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'ledger' | 'rules'>('ledger');
  const [status, setStatus] = useState<'all' | CommissionStatus>('all');
  const [role, setRole] = useState<'all' | CommissionRole>('all');
  const [range, setRange] = useState<ReportRange>('yearly');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [ruleFormOpen, setRuleFormOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<CommissionRule | null>(null);
  const [deletingRule, setDeletingRule] = useState<CommissionRule | null>(null);

  const entries = useQuery({
    queryKey: ['commissions', 'admin', range],
    queryFn: () => api.commissions.listCommissionEntries({ range }),
  });
  const rules = useQuery({ queryKey: ['commissions', 'rules'], queryFn: () => api.commissions.listCommissionRules() });
  const products = useQuery({ queryKey: ['products', 'admin'], queryFn: () => api.catalog.listProductCatalog({ includeInactive: true }) });
  const categories = useQuery({ queryKey: ['categories', 'admin'], queryFn: () => api.catalog.listProductCategories() });
  const villages = useQuery({ queryKey: ['villages', 'admin'], queryFn: () => api.locations.listVillages() });

  const all = entries.data ?? [];
  const filtered = useMemo(
    () =>
      all.filter((e) => {
        if (status !== 'all' && e.status !== status) return false;
        if (role !== 'all' && e.role !== role) return false;
        return true;
      }),
    [all, status, role],
  );

  const totals = useMemo(() => {
    const sum = (s: CommissionStatus) => all.filter((e) => e.status === s).reduce((acc, e) => acc + e.amount, 0);
    return { earned: all.reduce((acc, e) => acc + e.amount, 0), pending: sum('pending'), approved: sum('approved'), received: sum('received') };
  }, [all]);

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['commissions'], refetchType: 'active' }),
      queryClient.invalidateQueries({ queryKey: ['admin'], refetchType: 'active' }),
      queryClient.invalidateQueries({ queryKey: ['reports'], refetchType: 'active' }),
    ]);
  };

  const setEntryStatus = async (e: CommissionEntryView, next: CommissionStatus) => {
    setBusyId(e.id);
    try {
      await api.commissions.updateCommissionEntryStatusById(e.id, next);
      toast.success(`${e.profile_name} · ${formatCurrency(e.amount)} marked ${COMMISSION_STATUS_LABELS[next].toLowerCase()}`);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update the commission entry');
    } finally {
      setBusyId(null);
    }
  };

  const toggleRule = async (r: CommissionRule) => {
    setBusyId(r.id);
    try {
      await api.commissions.saveCommissionRule({
        id: r.id,
        role: r.role,
        product_id: r.product_id,
        category_id: r.category_id,
        rate_type: r.rate_type,
        rate_value: r.rate_value,
        is_active: !r.is_active,
      });
      toast.success(r.is_active ? 'Rule paused' : 'Rule activated');
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update the rule');
    } finally {
      setBusyId(null);
    }
  };

  const deleteRule = async () => {
    if (!deletingRule) return;
    setBusyId(deletingRule.id);
    try {
      await api.commissions.deleteCommissionRuleById(deletingRule.id);
      toast.success('Commission rule deleted');
      setDeletingRule(null);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete the rule');
    } finally {
      setBusyId(null);
    }
  };

  const productById = useMemo(() => new Map((products.data ?? []).map((p) => [p.id, p.name])), [products.data]);
  const categoryById = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c.name])), [categories.data]);
  const villageById = useMemo(() => new Map((villages.data ?? []).map((v) => [v.id, v.name])), [villages.data]);

  const entryColumns = useMemo<AdminColumn<CommissionEntryView>[]>(
    () => [
      {
        id: 'order',
        header: 'Order / date',
        accessorFn: (e) => `${e.order_no} ${e.farmer_name} ${e.profile_name}`,
        cell: ({ row }) => (
          <div>
            <div className="font-bold text-ink">{row.original.order_no}</div>
            <div className="text-[11px] text-ink-muted">{formatDate(row.original.order_date, false)} · {row.original.farmer_name}</div>
          </div>
        ),
      },
      {
        id: 'product',
        header: 'Item',
        accessorFn: (e) => `${e.product_name} ${e.pack_size}`,
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-ink">{row.original.product_name}</div>
            <div className="text-[11px] text-ink-muted">{row.original.pack_size} × {row.original.qty} · {formatCurrency(row.original.line_total)}</div>
          </div>
        ),
      },
      {
        id: 'role',
        header: 'Beneficiary',
        accessorKey: 'role',
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-ink">{row.original.profile_name}</div>
            <div className="text-[11px] text-ink-muted">{ROLE_LABELS[row.original.role]}</div>
          </div>
        ),
      },
      {
        id: 'amount',
        header: 'Commission',
        accessorKey: 'amount',
        cell: ({ row }) => <span className="font-extrabold tabular-nums text-ink">{formatCurrency(row.original.amount)}</span>,
      },
      {
        id: 'status',
        header: 'Status',
        accessorKey: 'status',
        cell: ({ row }) => (
          <div>
            <CommissionPill status={row.original.status} />
            {row.original.settled_at ? <div className="mt-0.5 text-[10.5px] text-ink-muted">Settled {formatDate(row.original.settled_at, false)}</div> : null}
          </div>
        ),
      },
      {
        id: 'actions',
        header: 'Settlement',
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => {
          const e = row.original;
          if (e.status === 'received') return <span className="text-[11px] font-semibold text-ink-muted">Settled</span>;
          const next: CommissionStatus = e.status === 'pending' ? 'approved' : 'received';
          return (
            <Button
              size="sm"
              variant={next === 'approved' ? 'secondary' : 'default'}
              loading={busyId === e.id}
              onClick={() => void setEntryStatus(e, next)}
            >
              {next === 'approved' ? 'Approve' : <><Check className="size-3.5" /> Mark received</>}
            </Button>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [busyId],
  );

  const ruleColumns = useMemo<AdminColumn<CommissionRule>[]>(
    () => [
      { id: 'role', header: 'Role', accessorKey: 'role', cell: ({ row }) => <Badge tone={row.original.role === 'channel_partner' ? 'info' : 'purple'}>{ROLE_LABELS[row.original.role]}</Badge> },
      {
        id: 'scope',
        header: 'Applies to',
        enableSorting: false,
        accessorFn: (r) => (r.product_id ? `Product ${productById.get(r.product_id) ?? r.product_id}` : r.category_id ? `Category ${categoryById.get(r.category_id) ?? r.category_id}` : 'Global'),
        cell: ({ row }) => {
          const r = row.original;
          if (r.product_id) return <Badge tone="green">Product · {productById.get(r.product_id) ?? r.product_id}</Badge>;
          if (r.category_id) return <Badge tone="info">Category · {categoryById.get(r.category_id) ?? r.category_id}</Badge>;
          return <Badge tone="neutral">Global</Badge>;
        },
        sortingFn: (a, b) => {
          const rank = (r: CommissionRule) => (r.product_id ? 0 : r.category_id ? 1 : 2);
          return rank(a.original) - rank(b.original);
        },
      },
      {
        id: 'rate',
        header: 'Rate',
        accessorKey: 'rate_value',
        cell: ({ row }) => (
          <div>
            <div className="font-extrabold tabular-nums text-ink">{formatCommissionRate(row.original)}</div>
            <div className="text-[11px] text-ink-muted">{row.original.rate_type === 'percentage' ? 'of line total' : 'per pack sold'}</div>
          </div>
        ),
      },
      {
        id: 'active',
        header: 'Status',
        accessorKey: 'is_active',
        cell: ({ row }) => <Badge tone={row.original.is_active ? 'success' : 'neutral'} dot>{row.original.is_active ? 'Active' : 'Paused'}</Badge>,
        sortingFn: (a, b) => Number(a.original.is_active) - Number(b.original.is_active),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="sm" onClick={() => setEditingRule(row.original)}>
              <Pencil className="size-3.5" /> Edit
            </Button>
            <Button variant="outline" size="sm" loading={busyId === row.original.id} onClick={() => void toggleRule(row.original)}>
              {row.original.is_active ? 'Pause' : 'Activate'}
            </Button>
            <Button variant="dangerOutline" size="sm" onClick={() => setDeletingRule(row.original)}>
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [busyId, productById, categoryById],
  );

  return (
    <div>
      <PageHeader
        title="Commissions"
        description="Commission entries are generated once per delivered order item for the farmer's Channel Partner and village agronomist, using product → category → global rule priority."
        actions={
          tab === 'rules' ? (
            <Button onClick={() => setRuleFormOpen(true)}>
              <Plus className="size-4" /> Add rule
            </Button>
          ) : (
            <div className="w-40">
              <Select value={range} onChange={(e) => setRange(e.target.value as ReportRange)} aria-label="Commission period">
                {REPORT_RANGES.map((r) => (
                  <option key={r} value={r}>
                    {REPORT_RANGE_LABELS[r]}
                  </option>
                ))}
              </Select>
            </div>
          )
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={`Earned · ${REPORT_RANGE_LABELS[range]}`} value={formatCurrency(totals.earned)} hint={`${all.length} entries`} icon={<IndianRupee className="size-4" />} tone="green" />
        <StatCard label="Pending" value={formatCurrency(totals.pending)} hint="Generated on delivery, not yet approved" tone="amber" />
        <StatCard label="Approved" value={formatCurrency(totals.approved)} hint="Ready to pay out" tone="blue" />
        <StatCard label="Received / settled" value={formatCurrency(totals.received)} hint="Paid to Channel Partners & agronomists" tone="purple" />
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'ledger', label: 'Commission ledger', count: all.length },
          { value: 'rules', label: 'Commission rules', count: rules.data?.length ?? 0 },
        ]}
        className="mb-4"
      />

      {tab === 'ledger' ? (
        <Card>
          <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3">
            <div className="w-44">
              <Field label="Status" className="mb-0">
                <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
                  <option value="all">All statuses</option>
                  {COMMISSION_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {COMMISSION_STATUS_LABELS[s]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="w-48">
              <Field label="Role" className="mb-0">
                <Select value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
                  <option value="all">All roles</option>
                  {COMMISSION_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            {status !== 'all' || role !== 'all' ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setStatus('all');
                  setRole('all');
                }}
              >
                <RotateCcw className="size-3.5" /> Clear filters
              </Button>
            ) : null}
            <span className="pb-2.5 text-[11px] font-semibold text-ink-muted">
              Showing {filtered.length} of {all.length} entries for {REPORT_RANGE_LABELS[range].toLowerCase()}
            </span>
          </div>
          <DataTable
            data={filtered}
            columns={entryColumns}
            loading={entries.isLoading}
            error={entries.isError ? (entries.error instanceof Error ? entries.error.message : 'Could not load commissions') : null}
            onRetry={() => void entries.refetch()}
            searchPlaceholder="Search order no, farmer, beneficiary, product…"
            getRowId={(e) => e.id}
            emptyTitle="No commission entries"
            emptyMessage="Commission is generated automatically when an order is marked delivered or payment confirmed. Try a wider period."
          />
        </Card>
      ) : (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <p className="text-xs text-ink-soft">
              <span className="font-bold text-ink">Resolution order:</span> product-specific rule → category rule → global rule. Percentage is rounded to 2 decimals on the line total; fixed is paid per pack.
            </p>
          </div>
          <DataTable
            data={rules.data ?? []}
            columns={ruleColumns}
            loading={rules.isLoading}
            error={rules.isError ? (rules.error instanceof Error ? rules.error.message : 'Could not load rules') : null}
            onRetry={() => void rules.refetch()}
            searchPlaceholder="Search role, product, category…"
            getRowId={(r) => r.id}
            initialPageSize={20}
            emptyTitle="No commission rules"
            emptyMessage="Add a global rule first, then override for specific categories or products."
            emptyAction={
              <Button size="sm" onClick={() => setRuleFormOpen(true)}>
                <Plus className="size-3.5" /> Add rule
              </Button>
            }
          />
        </Card>
      )}

      <RuleFormDialog
        key={editingRule?.id ?? (ruleFormOpen ? 'new' : 'closed')}
        open={ruleFormOpen || !!editingRule}
        rule={editingRule ?? undefined}
        products={(products.data ?? []).map((p) => ({ id: p.id, name: `${p.name} · ${p.brand?.name ?? ''}` }))}
        categories={(categories.data ?? []).map((c) => ({ id: c.id, name: c.name }))}
        onClose={() => {
          setRuleFormOpen(false);
          setEditingRule(null);
        }}
        onSaved={() => {
          setRuleFormOpen(false);
          setEditingRule(null);
          void refresh();
        }}
      />

      <Dialog
        open={!!deletingRule}
        onOpenChange={(o) => {
          if (!o) setDeletingRule(null);
        }}
        title="Delete commission rule?"
        description="Existing commission entries are not affected."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeletingRule(null)}>
              Cancel
            </Button>
            <Button variant="destructive" loading={busyId === deletingRule?.id} onClick={() => void deleteRule()}>
              Delete rule
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-soft">
          {deletingRule ? describeRule(deletingRule, productById, categoryById) : ''} will be removed. Future orders will fall back to the next matching rule.
        </p>
      </Dialog>
    </div>
  );
}

function describeRule(r: CommissionRule, productById: Map<string, string>, categoryById: Map<string, string>): string {
  const scope = r.product_id ? `Product (${productById.get(r.product_id) ?? r.product_id})` : r.category_id ? `Category (${categoryById.get(r.category_id) ?? r.category_id})` : 'Global';
  return `${ROLE_LABELS[r.role]} · ${scope} · ${formatCommissionRate(r)}`;
}

function RuleFormDialog({
  open,
  rule,
  products,
  categories,
  onClose,
  onSaved,
}: {
  open: boolean;
  rule?: CommissionRule;
  products: { id: string; name: string }[];
  categories: { id: string; name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const editing = !!rule;
  const initialScope: 'global' | 'category' | 'product' = rule?.product_id ? 'product' : rule?.category_id ? 'category' : 'global';
  const [role, setRole] = useState<CommissionRole>(rule?.role ?? 'channel_partner');
  const [scope, setScope] = useState<'global' | 'category' | 'product'>(initialScope);
  const [productId, setProductId] = useState(rule?.product_id ?? '');
  const [categoryId, setCategoryId] = useState(rule?.category_id ?? '');
  const [rateType, setRateType] = useState<'percentage' | 'fixed'>(rule?.rate_type ?? 'percentage');
  const [rateValue, setRateValue] = useState(String(rule?.rate_value ?? 5));
  const [isActive, setIsActive] = useState(rule?.is_active ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const parsed = commissionRuleSchema.safeParse({
      role,
      scope,
      product_id: scope === 'product' ? productId || null : null,
      category_id: scope === 'category' ? categoryId || null : null,
      rate_type: rateType,
      rate_value: Number(rateValue),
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
      await api.commissions.saveCommissionRule({
        id: rule?.id,
        role: parsed.data.role,
        product_id: parsed.data.product_id ?? null,
        category_id: parsed.data.category_id ?? null,
        rate_type: parsed.data.rate_type,
        rate_value: parsed.data.rate_value,
        is_active: parsed.data.is_active,
      });
      toast.success(editing ? 'Commission rule updated' : 'Commission rule added');
      onSaved();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not save the rule');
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
      title={editing ? 'Edit commission rule' : 'Add commission rule'}
      description="Rules are matched per role: product-specific beats category, which beats global."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            {editing ? 'Save changes' : 'Add rule'}
          </Button>
        </>
      }
    >
      {banner ? <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-700">{banner}</div> : null}
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="Role" required error={errors.role}>
          <Select value={role} onChange={(e) => setRole(e.target.value as CommissionRole)}>
            {COMMISSION_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Scope" required error={errors.scope} hint="Product overrides category, category overrides global.">
          <Select value={scope} onChange={(e) => setScope(e.target.value as typeof scope)}>
            <option value="global">Global — all products</option>
            <option value="category">Category — all products in a category</option>
            <option value="product">Product — one specific product</option>
          </Select>
        </Field>
        {scope === 'category' ? (
          <Field label="Category" required error={errors.category_id}>
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Select category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        {scope === 'product' ? (
          <Field label="Product" required error={errors.product_id}>
            <Select value={productId} onChange={(e) => setProductId(e.target.value)}>
              <option value="">Select product</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        <Field label="Rate type" required error={errors.rate_type}>
          <Select value={rateType} onChange={(e) => setRateType(e.target.value as 'percentage' | 'fixed')}>
            {RATE_TYPES.map((t) => (
              <option key={t} value={t}>
                {t === 'percentage' ? 'Percentage of line total' : 'Fixed amount per pack'}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={rateType === 'percentage' ? 'Rate (%)' : 'Rate (₹ per pack)'} required error={errors.rate_value}>
          <Input value={rateValue} onChange={(e) => setRateValue(e.target.value.replace(/[^0-9.]/g, ''))} inputMode="decimal" error={errors.rate_value} placeholder={rateType === 'percentage' ? '5' : '20'} />
        </Field>
      </div>
      <label className="mt-1 flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink-soft">
        <input type="checkbox" className="size-4 accent-agri-600" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
        Rule is active
      </label>
    </Dialog>
  );
}
