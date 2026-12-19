'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Layers, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import {
  formatCurrency,
  productSchema,
  variantSchema,
  type Brand,
  type Category,
  type ProductInput,
  type ProductListItem,
  type VariantWithStock,
} from '@agriconnect/shared';
import { api } from '@/lib/api';
import { DataTable, type AdminColumn } from '@/components/data-table';
import { Badge, Button, Card, Dialog, Field, Input, PageHeader, Select, StatCard, Tabs, Textarea } from '@/components/ui';
import { StockPill } from '@/components/badges';

const splitList = (value: string) =>
  Array.from(
    new Set(
      value
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  );

export default function ProductsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'products' | 'taxonomy'>('products');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProductListItem | null>(null);
  const [packsForId, setPacksForId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const products = useQuery({ queryKey: ['products', 'admin'], queryFn: () => api.catalog.listProducts({ includeInactive: true }) });
  const categories = useQuery({ queryKey: ['categories', 'admin'], queryFn: () => api.catalog.listCategories() });
  const brands = useQuery({ queryKey: ['brands', 'admin'], queryFn: () => api.catalog.listBrands() });

  const all = products.data ?? [];
  const cats = categories.data ?? [];
  const brs = brands.data ?? [];
  const packsFor = packsForId ? all.find((p) => p.id === packsForId) ?? null : null;

  const filtered = useMemo(
    () => all.filter((p) => (categoryFilter ? p.category_id === categoryFilter : true)).filter((p) => (brandFilter ? p.brand_id === brandFilter : true)),
    [all, categoryFilter, brandFilter],
  );

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['products'] }),
      queryClient.invalidateQueries({ queryKey: ['categories'] }),
      queryClient.invalidateQueries({ queryKey: ['brands'] }),
      queryClient.invalidateQueries({ queryKey: ['inventory'] }),
      queryClient.invalidateQueries({ queryKey: ['crops'] }),
      queryClient.invalidateQueries({ queryKey: ['admin'] }),
    ]);
  };

  const toggleActive = async (p: ProductListItem) => {
    setBusyId(p.id);
    try {
      await api.admin.setProductActive(p.id, !p.is_active);
      toast.success(p.is_active ? `${p.name} paused — hidden from the marketplace` : `${p.name} is live on the marketplace`);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update the product');
    } finally {
      setBusyId(null);
    }
  };

  const columns = useMemo<AdminColumn<ProductListItem>[]>(
    () => [
      {
        id: 'product',
        header: 'Product',
        accessorFn: (p) => `${p.name} ${p.brand?.name ?? ''} ${p.category?.name ?? ''} ${p.crops.join(' ')} ${p.pests.join(' ')} ${p.diseases.join(' ')}`,
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={row.original.images[0] ?? ''} alt="" className="size-11 shrink-0 rounded-xl border border-line bg-cream-dark object-cover" />
            <div className="min-w-0">
              <div className="truncate font-bold text-ink">{row.original.name}</div>
              <div className="truncate text-[11px] text-ink-muted">
                {row.original.brand?.name ?? 'No brand'} · {row.original.category?.name ?? 'Uncategorised'}
              </div>
            </div>
          </div>
        ),
      },
      {
        id: 'packs',
        header: 'Packs & price',
        enableSorting: false,
        enableGlobalFilter: false,
        accessorFn: (p) => p.variants.length,
        cell: ({ row }) => (
          <div>
            <div className="font-semibold tabular-nums text-ink">
              {row.original.min_price === row.original.max_price ? formatCurrency(row.original.min_price) : `${formatCurrency(row.original.min_price)} – ${formatCurrency(row.original.max_price)}`}
            </div>
            <div className="text-[11px] text-ink-muted">
              {row.original.variants.length} pack{row.original.variants.length === 1 ? '' : 's'} · {row.original.variants.map((v) => v.pack_size).join(', ')}
            </div>
          </div>
        ),
      },
      {
        id: 'stock',
        header: 'Stock',
        enableSorting: false,
        enableGlobalFilter: false,
        accessorFn: (p) => p.variants.reduce((s, v) => s + v.available_qty, 0),
        cell: ({ row }) => {
          const variants = row.original.variants;
          const total = variants.reduce((s, v) => s + v.available_qty, 0);
          const reserved = variants.reduce((s, v) => s + v.reserved_qty, 0);
          const worst = variants.some((v) => v.stock_status === 'out_of_stock') ? 'out_of_stock' : variants.some((v) => v.stock_status === 'low_stock') ? 'low_stock' : 'in_stock';
          return (
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold tabular-nums text-ink">{total}</span>
                <StockPill status={worst} />
              </div>
              <div className="text-[11px] text-ink-muted">{reserved} reserved</div>
            </div>
          );
        },
      },
      {
        id: 'tags',
        header: 'Crops / pests / diseases',
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => {
          const p = row.original;
          const tags = [...p.crops.map((t) => ({ t, tone: 'green' as const })), ...p.pests.map((t) => ({ t, tone: 'amber' as const })), ...p.diseases.map((t) => ({ t, tone: 'red' as const }))];
          if (tags.length === 0) return <span className="text-[11px] text-ink-muted">No tags</span>;
          return (
            <div className="flex max-w-[220px] flex-wrap gap-1">
              {tags.slice(0, 5).map((x) => (
                <Badge key={`${x.tone}-${x.t}`} tone={x.tone === 'amber' ? 'warning' : x.tone === 'red' ? 'danger' : 'success'}>
                  {x.t}
                </Badge>
              ))}
              {tags.length > 5 ? <span className="text-[10.5px] font-bold text-ink-muted">+{tags.length - 5}</span> : null}
            </div>
          );
        },
      },
      {
        id: 'status',
        header: 'Status',
        accessorKey: 'is_active',
        cell: ({ row }) => <Badge tone={row.original.is_active ? 'success' : 'neutral'} dot>{row.original.is_active ? 'Live' : 'Paused'}</Badge>,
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
            <Button variant="outline" size="sm" onClick={() => setPacksForId(row.original.id)}>
              <Layers className="size-3.5" /> Packs
            </Button>
            <Button variant={row.original.is_active ? 'dangerOutline' : 'secondary'} size="sm" loading={busyId === row.original.id} onClick={() => void toggleActive(row.original)}>
              <Power className="size-3.5" /> {row.original.is_active ? 'Pause' : 'Publish'}
            </Button>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [busyId],
  );

  const live = all.filter((p) => p.is_active).length;
  const totalStock = all.reduce((s, p) => s + p.variants.reduce((x, v) => x + v.available_qty, 0), 0);
  const lowOrOut = all.filter((p) => p.variants.some((v) => v.stock_status !== 'in_stock')).length;

  return (
    <div>
      <PageHeader
        title="Products"
        description="Manage the agri-input catalogue: categories, brands, products, pack sizes with prices, opening stock, images and crop/pest/disease tags."
        actions={
          <Button onClick={() => setFormOpen(true)}>
            <Plus className="size-4" /> Add product
          </Button>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Products" value={all.length} hint={`${live} live on marketplace`} tone="green" />
        <StatCard label="Pack sizes (variants)" value={all.reduce((s, p) => s + p.variants.length, 0)} hint="Each pack has its own price & stock" tone="blue" />
        <StatCard label="Available packs" value={totalStock} hint="Sum of available stock" tone="purple" />
        <StatCard label="Products needing restock" value={lowOrOut} hint="At least one pack low or out of stock" tone={lowOrOut ? 'amber' : 'green'} />
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'products', label: 'Products', count: all.length },
          { value: 'taxonomy', label: 'Categories & brands', count: cats.length + brs.length },
        ]}
        className="mb-4"
      />

      {tab === 'products' ? (
        <Card>
          <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3">
            <div className="w-52">
              <Field label="Category" className="mb-0">
                <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                  <option value="">All categories</option>
                  {cats.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="w-48">
              <Field label="Brand" className="mb-0">
                <Select value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)}>
                  <option value="">All brands</option>
                  {brs.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            {categoryFilter || brandFilter ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setCategoryFilter('');
                  setBrandFilter('');
                }}
              >
                Clear filters
              </Button>
            ) : null}
          </div>
          <DataTable
            data={filtered}
            columns={columns}
            loading={products.isLoading}
            error={products.isError ? (products.error instanceof Error ? products.error.message : 'Could not load products') : null}
            onRetry={() => void products.refetch()}
            searchPlaceholder="Search product, brand, category, crop, pest, disease…"
            getRowId={(p) => p.id}
            minWidth={980}
            emptyTitle="No products in this view"
            emptyMessage="Add a product with at least one pack size to start selling."
          />
        </Card>
      ) : (
        <TaxonomySection
          categories={cats}
          brands={brs}
          products={all}
          onChanged={() => void refresh()}
        />
      )}

      <ProductFormDialog
        key={editing ? `edit-${editing.id}` : formOpen ? 'create-open' : 'create-closed'}
        open={formOpen || !!editing}
        product={editing ?? undefined}
        categories={cats}
        brands={brs}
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

      <VariantsDialog
        key={packsForId ? `packs-${packsForId}` : 'packs-closed'}
        product={packsFor}
        onClose={() => setPacksForId(null)}
        onChanged={() => void refresh()}
      />
    </div>
  );
}

/* ─────────────────────────── Product form ─────────────────────────── */

function ProductFormDialog({
  open,
  product,
  categories,
  brands,
  onClose,
  onSaved,
}: {
  open: boolean;
  product?: ProductListItem;
  categories: Category[];
  brands: Brand[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const editing = !!product;
  const [name, setName] = useState(product?.name ?? '');
  const [categoryId, setCategoryId] = useState(product?.category_id ?? '');
  const [brandId, setBrandId] = useState(product?.brand_id ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [composition, setComposition] = useState(product?.composition ?? '');
  const [recommendedDosage, setRecommendedDosage] = useState(product?.recommended_dosage ?? '');
  const [usageInstructions, setUsageInstructions] = useState(product?.usage_instructions ?? '');
  const [specifications, setSpecifications] = useState(product?.specifications ?? '');
  const [imagesText, setImagesText] = useState((product?.images ?? []).join('\n'));
  const [cropsText, setCropsText] = useState((product?.crops ?? []).join(', '));
  const [pestsText, setPestsText] = useState((product?.pests ?? []).join(', '));
  const [diseasesText, setDiseasesText] = useState((product?.diseases ?? []).join(', '));
  const [isActive, setIsActive] = useState(product?.is_active ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const images = splitList(imagesText).filter((u) => /^https?:\/\//.test(u));
    if (splitList(imagesText).length !== images.length) {
      setErrors({ images: 'Every image must be a valid http(s) URL' });
      return;
    }
    const parsed = productSchema.safeParse({
      name,
      category_id: categoryId,
      brand_id: brandId || null,
      description,
      composition,
      specifications,
      usage_instructions: usageInstructions,
      recommended_dosage: recommendedDosage,
      images,
      is_active: isActive,
      crops: splitList(cropsText),
      pests: splitList(pestsText),
      diseases: splitList(diseasesText),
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
      const input: ProductInput = {
        id: product?.id,
        name: parsed.data.name,
        brand_id: parsed.data.brand_id || null,
        category_id: parsed.data.category_id,
        description: parsed.data.description,
        composition: parsed.data.composition ?? '',
        specifications: parsed.data.specifications ?? '',
        usage_instructions: parsed.data.usage_instructions ?? '',
        recommended_dosage: parsed.data.recommended_dosage ?? '',
        images: parsed.data.images ?? [],
        is_active: parsed.data.is_active ?? true,
        crops: parsed.data.crops ?? [],
        pests: parsed.data.pests ?? [],
        diseases: parsed.data.diseases ?? [],
      };
      const saved = await api.admin.saveProduct(input);
      toast.success(editing ? `${saved.name} updated` : `${saved.name} created. Add pack sizes & opening stock next.`);
      onSaved();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not save the product');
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
      title={editing ? `Edit ${product?.name}` : 'Add product'}
      description="Tags power the marketplace filters and the crop calendar recommendations."
      size="xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            {editing ? 'Save changes' : 'Create product'}
          </Button>
        </>
      }
    >
      {banner ? <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-700">{banner}</div> : null}
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="Product name" required error={errors.name} className="sm:col-span-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Neem Oil 10,000 PPM" error={errors.name} autoFocus />
        </Field>
        <Field label="Category" required error={errors.category_id}>
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} error={errors.category_id}>
            <option value="">Select category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Brand" error={errors.brand_id}>
          <Select value={brandId} onChange={(e) => setBrandId(e.target.value)}>
            <option value="">No brand / generic</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Description" required error={errors.description} className="sm:col-span-2">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What the product does, target crops and key benefits…" error={errors.description} />
        </Field>
        <Field label="Composition" error={errors.composition}>
          <Input value={composition} onChange={(e) => setComposition(e.target.value)} placeholder="e.g. Azadirachtin 0.15% W/W" />
        </Field>
        <Field label="Recommended dosage" error={errors.recommended_dosage}>
          <Input value={recommendedDosage} onChange={(e) => setRecommendedDosage(e.target.value)} placeholder="e.g. 2–3 ml per litre of water" />
        </Field>
        <Field label="Usage instructions" error={errors.usage_instructions} className="sm:col-span-2">
          <Textarea value={usageInstructions} onChange={(e) => setUsageInstructions(e.target.value)} placeholder="Spray guidance, waiting period, precautions…" />
        </Field>
        <Field label="Specifications" error={errors.specifications} className="sm:col-span-2">
          <Textarea value={specifications} onChange={(e) => setSpecifications(e.target.value)} placeholder="Packaging, shelf life, technical details…" />
        </Field>
        <Field label="Image URLs (one per line, up to 6)" error={errors.images} hint="Use Unsplash / CDN links. The first image is the cover." className="sm:col-span-2">
          <Textarea value={imagesText} onChange={(e) => setImagesText(e.target.value)} placeholder="https://images.unsplash.com/photo-…" className="font-mono text-xs" />
        </Field>
        <Field label="Crops (comma separated)" error={errors.crops} hint="e.g. Cotton, Tomato, Wheat">
          <Input value={cropsText} onChange={(e) => setCropsText(e.target.value)} placeholder="Cotton, Tomato" />
        </Field>
        <Field label="Pests (comma separated)" error={errors.pests}>
          <Input value={pestsText} onChange={(e) => setPestsText(e.target.value)} placeholder="Whitefly, Aphids" />
        </Field>
        <Field label="Diseases (comma separated)" error={errors.diseases} className="sm:col-span-2">
          <Input value={diseasesText} onChange={(e) => setDiseasesText(e.target.value)} placeholder="Early blight, Powdery mildew" />
        </Field>
      </div>
      <label className="mt-1 flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink-soft">
        <input type="checkbox" className="size-4 accent-agri-600" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
        Product is live on the marketplace
      </label>
    </Dialog>
  );
}

/* ─────────────────────────── Variants ─────────────────────────── */

function VariantsDialog({ product, onClose, onChanged }: { product: ProductListItem | null; onClose: () => void; onChanged: () => void }) {
  const [editing, setEditing] = useState<VariantWithStock | null>(null);
  const [adding, setAdding] = useState(false);
  const [packSize, setPackSize] = useState('');
  const [price, setPrice] = useState('');
  const [openingStock, setOpeningStock] = useState('0');
  const [threshold, setThreshold] = useState('20');
  const [isActive, setIsActive] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (!product) return null;

  const startAdd = () => {
    setAdding(true);
    setEditing(null);
    setPackSize('');
    setPrice('');
    setOpeningStock('0');
    setThreshold('20');
    setIsActive(true);
    setErrors({});
    setBanner(null);
  };

  const startEdit = (v: VariantWithStock) => {
    setEditing(v);
    setAdding(false);
    setPackSize(v.pack_size);
    setPrice(String(v.price));
    setOpeningStock(String(v.available_qty));
    setThreshold(String(v.low_stock_threshold));
    setIsActive(v.is_active);
    setErrors({});
    setBanner(null);
  };

  const submit = async () => {
    const parsed = variantSchema.safeParse({
      pack_size: packSize,
      price: Number(price),
      is_active: isActive,
      opening_stock: Number(openingStock),
      low_stock_threshold: Number(threshold),
    });
    if (!parsed.success) {
      const map: Record<string, string> = {};
      for (const issue of parsed.error.issues) map[String(issue.path[0])] = issue.message;
      setErrors(map);
      return;
    }
    setErrors({});
    setBanner(null);
    setBusy('save');
    try {
      await api.admin.saveVariant({
        id: editing?.id,
        product_id: product.id,
        pack_size: parsed.data.pack_size,
        price: parsed.data.price,
        is_active: parsed.data.is_active ?? true,
        opening_stock: editing ? undefined : parsed.data.opening_stock ?? 0,
        low_stock_threshold: parsed.data.low_stock_threshold ?? 20,
      });
      toast.success(editing ? 'Pack updated' : `Pack "${parsed.data.pack_size}" added`);
      setAdding(false);
      setEditing(null);
      onChanged();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not save the pack');
    } finally {
      setBusy(null);
    }
  };

  const toggle = async (v: VariantWithStock) => {
    setBusy(`toggle-${v.id}`);
    try {
      await api.admin.setVariantActive(v.id, !v.is_active);
      toast.success(v.is_active ? 'Pack paused' : 'Pack activated');
      onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update the pack');
    } finally {
      setBusy(null);
    }
  };

  const formOpen = adding || !!editing;

  return (
    <Dialog
      open={!!product}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={`Pack sizes · ${product.name}`}
      description="Each pack size has its own price, stock and low-stock threshold. Opening stock for new packs is recorded as a stock-received ledger entry."
      size="xl"
      footer={
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="overflow-hidden rounded-xl border border-line">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                {['Pack size', 'Price', 'Available', 'Reserved', 'Low at', 'Status', ''].map((h) => (
                  <th key={h} className="whitespace-nowrap border-b border-line bg-cream/70 px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-ink-muted">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {product.variants.map((v) => (
                <tr key={v.id}>
                  <td className="border-b border-line/70 px-3 py-2 font-bold text-ink">{v.pack_size}</td>
                  <td className="border-b border-line/70 px-3 py-2 font-semibold tabular-nums text-ink">{formatCurrency(v.price)}</td>
                  <td className="border-b border-line/70 px-3 py-2 font-extrabold tabular-nums text-ink">{v.available_qty}</td>
                  <td className="border-b border-line/70 px-3 py-2 tabular-nums">{v.reserved_qty}</td>
                  <td className="border-b border-line/70 px-3 py-2 tabular-nums">{v.low_stock_threshold}</td>
                  <td className="border-b border-line/70 px-3 py-2">
                    <div className="flex flex-wrap items-center gap-1">
                      <StockPill status={v.stock_status} />
                      {!v.is_active ? <Badge tone="neutral">Paused</Badge> : null}
                    </div>
                  </td>
                  <td className="border-b border-line/70 px-3 py-2">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button variant="outline" size="sm" onClick={() => startEdit(v)}>
                        <Pencil className="size-3.5" /> Edit
                      </Button>
                      <Button variant={v.is_active ? 'dangerOutline' : 'secondary'} size="sm" loading={busy === `toggle-${v.id}`} onClick={() => void toggle(v)}>
                        {v.is_active ? 'Pause' : 'Activate'}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!formOpen ? (
          <Button variant="secondary" onClick={startAdd}>
            <Plus className="size-4" /> Add pack size
          </Button>
        ) : (
          <div className="rounded-xl border border-line bg-cream/50 p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-sm font-bold text-ink">{editing ? `Edit pack · ${editing.pack_size}` : 'New pack size'}</div>
              <Button variant="ghost" size="sm" onClick={() => { setAdding(false); setEditing(null); }}>
                Cancel
              </Button>
            </div>
            {banner ? <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-700">{banner}</div> : null}
            <div className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Pack size" required error={errors.pack_size}>
                <Input value={packSize} onChange={(e) => setPackSize(e.target.value)} placeholder="e.g. 500 ml / 1 kg / 5 L" error={errors.pack_size} />
              </Field>
              <Field label="Price (₹)" required error={errors.price}>
                <Input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="e.g. 450" inputMode="decimal" error={errors.price} />
              </Field>
              <Field label="Low-stock threshold" required error={errors.low_stock_threshold}>
                <Input value={threshold} onChange={(e) => setThreshold(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" error={errors.low_stock_threshold} />
              </Field>
              {!editing ? (
                <Field label="Opening stock" required error={errors.opening_stock} hint="Added to available stock and the ledger.">
                  <Input value={openingStock} onChange={(e) => setOpeningStock(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" error={errors.opening_stock} />
                </Field>
              ) : (
                <Field label="Current available stock" hint="Use Inventory → Adjust stock to change stock quantities.">
                  <Input value={String(editing.available_qty)} disabled />
                </Field>
              )}
              <div className="flex items-end pb-4">
                <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink-soft">
                  <input type="checkbox" className="size-4 accent-agri-600" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
                  Pack is sellable
                </label>
              </div>
            </div>
            <Button loading={busy === 'save'} onClick={() => void submit()}>
              {editing ? 'Save pack' : <><Plus className="size-4" /> Add pack</>}
            </Button>
          </div>
        )}
      </div>
    </Dialog>
  );
}

/* ─────────────────────────── Categories & brands ─────────────────────────── */

function TaxonomySection({ categories, brands, products, onChanged }: { categories: Category[]; brands: Brand[]; products: ProductListItem[]; onChanged: () => void }) {
  const [catDialog, setCatDialog] = useState<{ open: boolean; category?: Category }>({ open: false });
  const [brandDialog, setBrandDialog] = useState<{ open: boolean; brand?: Brand }>({ open: false });
  const [deletingBrand, setDeletingBrand] = useState<Brand | null>(null);
  const [busy, setBusy] = useState(false);

  const productCount = (catId: string) => products.filter((p) => p.category_id === catId).length;
  const brandCount = (brandId: string) => products.filter((p) => p.brand_id === brandId).length;

  const removeBrand = async () => {
    if (!deletingBrand) return;
    setBusy(true);
    try {
      await api.admin.deleteBrand(deletingBrand.id);
      toast.success(`Brand "${deletingBrand.name}" deleted`);
      setDeletingBrand(null);
      onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete the brand');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div>
            <div className="text-sm font-bold text-ink">Categories ({categories.length})</div>
            <div className="text-[11px] text-ink-muted">Used by the marketplace filter, tags and commission rules.</div>
          </div>
          <Button size="sm" onClick={() => setCatDialog({ open: true })}>
            <Plus className="size-3.5" /> Add category
          </Button>
        </div>
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                {['Category', 'Parent', 'Products', ''].map((h) => (
                  <th key={h} className="whitespace-nowrap border-b border-line bg-cream/70 px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-ink-muted">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => (
                <tr key={c.id}>
                  <td className="border-b border-line/70 px-4 py-2.5 font-bold text-ink">{c.name}</td>
                  <td className="border-b border-line/70 px-4 py-2.5 text-xs text-ink-muted">{categories.find((x) => x.id === c.parent_id)?.name ?? '—'}</td>
                  <td className="border-b border-line/70 px-4 py-2.5 tabular-nums">{productCount(c.id)}</td>
                  <td className="border-b border-line/70 px-4 py-2.5 text-right">
                    <Button variant="outline" size="sm" onClick={() => setCatDialog({ open: true, category: c })}>
                      <Pencil className="size-3.5" /> Edit
                    </Button>
                  </td>
                </tr>
              ))}
              {categories.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-ink-muted">No categories yet.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div>
            <div className="text-sm font-bold text-ink">Brands ({brands.length})</div>
            <div className="text-[11px] text-ink-muted">A brand used by any product cannot be deleted.</div>
          </div>
          <Button size="sm" onClick={() => setBrandDialog({ open: true })}>
            <Plus className="size-3.5" /> Add brand
          </Button>
        </div>
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                {['Brand', 'Products', ''].map((h) => (
                  <th key={h} className="whitespace-nowrap border-b border-line bg-cream/70 px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-ink-muted">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {brands.map((b) => (
                <tr key={b.id}>
                  <td className="border-b border-line/70 px-4 py-2.5 font-bold text-ink">
                    {b.name}
                    {b.logo_url ? <span className="ml-2 text-[10.5px] font-semibold text-ink-muted">logo set</span> : null}
                  </td>
                  <td className="border-b border-line/70 px-4 py-2.5 tabular-nums">{brandCount(b.id)}</td>
                  <td className="border-b border-line/70 px-4 py-2.5">
                    <div className="flex justify-end gap-1.5">
                      <Button variant="outline" size="sm" onClick={() => setBrandDialog({ open: true, brand: b })}>
                        <Pencil className="size-3.5" /> Edit
                      </Button>
                      <Button variant="dangerOutline" size="sm" onClick={() => setDeletingBrand(b)}>
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {brands.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-xs text-ink-muted">No brands yet.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      <CategoryDialog
        key={catDialog.category?.id ?? (catDialog.open ? 'new-cat' : 'closed-cat')}
        open={catDialog.open}
        category={catDialog.category}
        categories={categories}
        onClose={() => setCatDialog({ open: false })}
        onSaved={() => {
          setCatDialog({ open: false });
          onChanged();
        }}
      />
      <BrandDialog
        key={brandDialog.brand?.id ?? (brandDialog.open ? 'new-brand' : 'closed-brand')}
        open={brandDialog.open}
        brand={brandDialog.brand}
        onClose={() => setBrandDialog({ open: false })}
        onSaved={() => {
          setBrandDialog({ open: false });
          onChanged();
        }}
      />

      <Dialog
        open={!!deletingBrand}
        onOpenChange={(o) => {
          if (!o) setDeletingBrand(null);
        }}
        title="Delete brand?"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeletingBrand(null)}>
              Cancel
            </Button>
            <Button variant="destructive" loading={busy} onClick={() => void removeBrand()}>
              Delete brand
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-soft">“{deletingBrand?.name}” will be removed. Brands still linked to products cannot be deleted.</p>
      </Dialog>
    </div>
  );
}

function CategoryDialog({ open, category, categories, onClose, onSaved }: { open: boolean; category?: Category; categories: Category[]; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(category?.name ?? '');
  const [parentId, setParentId] = useState(category?.parent_id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (name.trim().length < 2) {
      setError('Category name must be at least 2 characters');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await api.admin.saveCategory({ id: category?.id, name: name.trim(), parent_id: parentId || null });
      toast.success(category ? 'Category updated' : 'Category added');
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the category');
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
      title={category ? `Edit ${category.name}` : 'Add category'}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            Save category
          </Button>
        </>
      }
    >
      <Field label="Name" required error={error ?? undefined}>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bio-fertilizers" autoFocus />
      </Field>
      <Field label="Parent category (optional)">
        <Select value={parentId} onChange={(e) => setParentId(e.target.value)}>
          <option value="">Top-level category</option>
          {categories.filter((c) => c.id !== category?.id).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
    </Dialog>
  );
}

function BrandDialog({ open, brand, onClose, onSaved }: { open: boolean; brand?: Brand; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(brand?.name ?? '');
  const [logoUrl, setLogoUrl] = useState(brand?.logo_url ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (name.trim().length < 2) {
      setError('Brand name must be at least 2 characters');
      return;
    }
    if (logoUrl.trim() && !/^https?:\/\//.test(logoUrl.trim())) {
      setError('Logo must be a valid http(s) URL');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await api.admin.saveBrand({ id: brand?.id, name: name.trim(), logo_url: logoUrl.trim() || null });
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
      <Field label="Brand name" required error={error ?? undefined}>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. GreenGrow Agro" autoFocus error={error ?? undefined} />
      </Field>
      <Field label="Logo URL (optional)">
        <Input value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://…" />
      </Field>
    </Dialog>
  );
}
