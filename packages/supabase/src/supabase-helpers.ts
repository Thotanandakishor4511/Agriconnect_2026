import {
  getCurrentSeason,
  isCurrentSeason,
  round2,
  seasonStart,
  stockStatusFor,
  type Attendance,
  type AttendanceRow,
  type CommissionEntryView,
  type CommissionLedgerEntry,
  type CommissionStatus,
  type CommissionSummary,
  type Consultation,
  type ConsultationRow,
  type Farmer,
  type FarmerCrop,
  type FarmerListItem,
  type FarmerQuery,
  type InventoryRow,
  type Order,
  type OrderItem,
  type OrderStatusHistory,
  type OrderWithRelations,
  type Profile,
  type QueryRow,
  type ReportRange,
  type Role,
  type StockLedgerRow,
  type StockStatus,
  type Village,
  type VisitReport,
  type VisitReportRow,
  type VisitSchedule,
  type VisitScheduleRow,
} from '@agriconnect/shared';
import { rangeStart } from '@agriconnect/shared';
import type { AgriSupabaseClient } from './supabase-client';

/* ─────────────────────────── query helpers ─────────────────────────── */

type Result<T> = { data: T | null; error: { message: string } | null };

export async function unwrap<T>(p: PromiseLike<Result<T>>, fallback = 'Request failed'): Promise<T> {
  const res = await p;
  if (res.error) throw new Error(res.error.message || fallback);
  return res.data as T;
}

export async function maybe<T>(p: PromiseLike<Result<T>>): Promise<T | null> {
  const res = await p;
  if (res.error) {
    // PGRST116 = no rows returned by .single()
    if (res.error.message?.toLowerCase().includes('0 rows') || res.error.message?.includes('PGRST116')) return null;
    throw new Error(res.error.message);
  }
  return res.data ?? null;
}

export function indexById<T extends { id: string }>(rows: T[]): Map<string, T> {
  return new Map(rows.map((r) => [r.id, r]));
}

export const lower = (v: string | null | undefined) => (v ?? '').toLowerCase();

/* ─────────────────────────── edge functions ─────────────────────────── */

type EdgeErrorWithContext = {
  message?: string;
  context?: {
    clone?: () => { json?: () => Promise<unknown>; text?: () => Promise<string> };
  };
};

/** Reads the JSON `{ error }` (or plain text) body of a failed Edge Function response. */
async function edgeErrorMessage(error: unknown): Promise<string> {
  const err = error as EdgeErrorWithContext | null;
  const response = err?.context?.clone?.();
  if (response) {
    try {
      const body = await response.json?.();
      if (body && typeof body === 'object') {
        const record = body as Record<string, unknown>;
        if (typeof record.error === 'string' && record.error.trim()) return record.error;
        if (typeof record.message === 'string' && record.message.trim()) return record.message;
      }
    } catch {
      // fall through to text body
    }
    try {
      const text = await response.text?.();
      if (text && text.trim()) return text.trim().slice(0, 240);
    } catch {
      // fall through to generic message
    }
  }
  if (err?.message && /failed to send|relay error|failed to fetch|network/i.test(err.message)) {
    return 'Could not reach the server. Check your connection and try again.';
  }
  return err?.message || 'Request failed';
}

/**
 * Invokes a Supabase Edge Function. Session JWT forwarding is handled by
 * supabase-js automatically; thrown errors carry the function's JSON message.
 */
export async function invokeEdge<T>(sb: AgriSupabaseClient, name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb.functions.invoke(name, { body });
  if (error) throw new Error(await edgeErrorMessage(error));
  if (data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string') {
    throw new Error((data as { error: string }).error);
  }
  return data as T;
}

export const SALE_STATUSES = ['delivered', 'payment_confirmed', 'payment_pending'];
export const isSaleStatus = (status: string) => SALE_STATUSES.includes(status);

/* ─────────────────────────── reference data ─────────────────────────── */

export async function fetchProfiles(sb: AgriSupabaseClient): Promise<Profile[]> {
  return unwrap<Profile[]>(sb.from('profiles').select('*'));
}

export async function fetchVillages(sb: AgriSupabaseClient): Promise<Village[]> {
  return unwrap<Village[]>(sb.from('villages').select('*').order('name'));
}

export async function fetchOrderItems(sb: AgriSupabaseClient, orderIds: string[]): Promise<OrderItem[]> {
  if (!orderIds.length) return [];
  return unwrap<OrderItem[]>(sb.from('order_items').select('*').in('order_id', orderIds));
}

export async function fetchOrderHistory(sb: AgriSupabaseClient, orderIds: string[]): Promise<OrderStatusHistory[]> {
  if (!orderIds.length) return [];
  return unwrap<OrderStatusHistory[]>(
    sb.from('order_status_history').select('*').in('order_id', orderIds).order('created_at', { ascending: true }),
  );
}

/** Attaches farmer/village/partner names, line items (with product image) and status history. */
export async function enrichOrders(sb: AgriSupabaseClient, orders: Order[]): Promise<OrderWithRelations[]> {
  if (!orders.length) return [];
  const ids = orders.map((o) => o.id);
  const [profiles, villages, items, history] = await Promise.all([
    fetchProfiles(sb),
    fetchVillages(sb),
    fetchOrderItems(sb, ids),
    fetchOrderHistory(sb, ids),
  ]);
  const profileMap = indexById(profiles);
  const villageMap = indexById(villages);

  const variantIds = Array.from(new Set(items.map((i) => i.variant_id)));
  const variants = variantIds.length
    ? await unwrap<{ id: string; product_id: string }[]>(sb.from('product_variants').select('id, product_id').in('id', variantIds))
    : [];
  const productIds = Array.from(new Set(variants.map((v) => v.product_id)));
  const products = productIds.length
    ? await unwrap<{ id: string; images: string[] }[]>(sb.from('products').select('id, images').in('id', productIds))
    : [];
  const productMap = new Map(products.map((p) => [p.id, p]));
  const variantProduct = new Map(variants.map((v) => [v.id, v.product_id]));

  const itemsByOrder = new Map<string, OrderItem[]>();
  for (const item of items) {
    const productId = variantProduct.get(item.variant_id);
    const image = productId ? productMap.get(productId)?.images?.[0] ?? null : null;
    const enriched: OrderItem = { ...item, image_url: image };
    const list = itemsByOrder.get(item.order_id) ?? [];
    list.push(enriched);
    itemsByOrder.set(item.order_id, list);
  }
  const historyByOrder = new Map<string, OrderStatusHistory[]>();
  for (const h of history) {
    const list = historyByOrder.get(h.order_id) ?? [];
    list.push(h);
    historyByOrder.set(h.order_id, list);
  }

  const farmers = orders.length
    ? await unwrap<Pick<Farmer, 'id' | 'profile_id'>[]>(
        sb.from('farmers').select('id, profile_id').in('id', Array.from(new Set(orders.map((o) => o.farmer_id)))),
      )
    : [];
  const farmerProfile = new Map(farmers.map((f) => [f.id, f.profile_id]));

  return orders.map((o) => {
    const fp = profileMap.get(farmerProfile.get(o.farmer_id) ?? '');
    return {
      ...o,
      farmer_name: fp?.full_name ?? 'Unknown farmer',
      farmer_phone: fp?.phone ?? '',
      village_name: o.village_id ? villageMap.get(o.village_id)?.name ?? null : null,
      placed_by_name: o.placed_by_profile_id ? profileMap.get(o.placed_by_profile_id)?.full_name ?? null : null,
      channel_partner_name: o.channel_partner_id ? profileMap.get(o.channel_partner_id)?.full_name ?? null : null,
      agronomist_name: o.agronomist_id ? profileMap.get(o.agronomist_id)?.full_name ?? null : null,
      items: itemsByOrder.get(o.id) ?? [],
      history: historyByOrder.get(o.id) ?? [],
    };
  });
}

/* ─────────────────────────── farmers ─────────────────────────── */

export async function enrichFarmers(sb: AgriSupabaseClient, farmers: Farmer[]): Promise<FarmerListItem[]> {
  if (!farmers.length) return [];
  const farmerIds = farmers.map((f) => f.id);
  const [profiles, villages, orders, crops, agroLinks, allCrops] = await Promise.all([
    fetchProfiles(sb),
    fetchVillages(sb),
    unwrap<Pick<Order, 'id' | 'farmer_id' | 'channel_partner_id' | 'status' | 'total' | 'created_at'>[]>(
      sb.from('orders').select('id, farmer_id, channel_partner_id, status, total, created_at').in('farmer_id', farmerIds),
    ),
    unwrap<FarmerCrop[]>(sb.from('farmer_crops').select('*').in('farmer_id', farmerIds)),
    unwrap<{ agronomist_id: string; village_id: string }[]>(sb.from('agronomist_villages').select('agronomist_id, village_id')),
    unwrap<{ id: string; name: string }[]>(sb.from('crops').select('id, name')),
  ]);
  const profileMap = indexById(profiles);
  const villageMap = indexById(villages);
  const cropMap = new Map(allCrops.map((c) => [c.id, c.name]));
  const start = seasonStart();

  return farmers.map((farmer) => {
    const profile = profileMap.get(farmer.profile_id) as Profile;
    const village = villageMap.get(farmer.village_id) ?? null;
    const cpId = village?.assigned_channel_partner_id ?? farmer.channel_partner_id;
    const agroId = agroLinks.find((av) => av.village_id === farmer.village_id)?.agronomist_id ?? null;
    const own = orders.filter((o) => o.farmer_id === farmer.id && o.status !== 'cancelled' && o.status !== 'rejected');
    const sorted = [...own].sort((a, b) => b.created_at.localeCompare(a.created_at));
    const cropNames = crops
      .filter((fc) => fc.farmer_id === farmer.id && isCurrentSeason(fc.season, fc.year))
      .map((fc) => cropMap.get(fc.crop_id))
      .filter((n): n is string => !!n);
    return {
      ...farmer,
      profile: profile ?? {
        id: farmer.profile_id,
        role: 'farmer' as Role,
        full_name: 'Unknown farmer',
        phone: '',
        email: null,
        avatar_url: null,
        is_active: farmer.is_active,
        language: 'en',
        created_at: farmer.created_at,
      },
      village,
      channel_partner: cpId ? profileMap.get(cpId) ?? null : null,
      agronomist: agroId ? profileMap.get(agroId) ?? null : null,
      total_orders: own.length,
      total_spent: round2(
        own.filter((o) => o.status === 'delivered' || o.status === 'payment_confirmed' || o.status === 'payment_pending').reduce((s, o) => s + Number(o.total), 0),
      ),
      last_order_at: sorted[0]?.created_at ?? null,
      ordered_this_season: own.some((o) => new Date(o.created_at) >= start),
      crops: Array.from(new Set(cropNames)),
    };
  });
}

/* ─────────────────────────── inventory ─────────────────────────── */

export async function fetchInventoryRows(sb: AgriSupabaseClient): Promise<InventoryRow[]> {
  const [inventory, variants, products, categories, brands] = await Promise.all([
    unwrap<{ id: string; variant_id: string; available_qty: number; reserved_qty: number; low_stock_threshold: number }[]>(
      sb.from('inventory').select('id, variant_id, available_qty, reserved_qty, low_stock_threshold'),
    ),
    unwrap<{ id: string; product_id: string; pack_size: string; price: number; is_active: boolean }[]>(
      sb.from('product_variants').select('id, product_id, pack_size, price, is_active'),
    ),
    unwrap<{ id: string; name: string; category_id: string | null; brand_id: string | null; images: string[]; is_active: boolean }[]>(
      sb.from('products').select('id, name, category_id, brand_id, images, is_active'),
    ),
    unwrap<{ id: string; name: string }[]>(sb.from('categories').select('id, name')),
    unwrap<{ id: string; name: string }[]>(sb.from('brands').select('id, name')),
  ]);
  const invMap = new Map(inventory.map((i) => [i.variant_id, i]));
  const productMap = indexById(products);
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));
  const brandMap = new Map(brands.map((b) => [b.id, b.name]));

  return variants
    .map((v) => {
      const inv = invMap.get(v.id);
      if (!inv) return null;
      const product = productMap.get(v.product_id);
      if (!product) return null;
      const status: StockStatus = stockStatusFor(inv.available_qty, inv.low_stock_threshold);
      const row: InventoryRow = {
        inventory_id: inv.id,
        variant_id: v.id,
        product_id: v.product_id,
        product_name: product.name,
        category_name: product.category_id ? categoryMap.get(product.category_id) ?? null : null,
        brand_name: product.brand_id ? brandMap.get(product.brand_id) ?? null : null,
        image_url: product.images?.[0] ?? null,
        pack_size: v.pack_size,
        price: Number(v.price),
        available_qty: inv.available_qty,
        reserved_qty: inv.reserved_qty,
        low_stock_threshold: inv.low_stock_threshold,
        stock_status: status,
        is_active: v.is_active && product.is_active,
      };
      return row;
    })
    .filter((r): r is InventoryRow => r !== null);
}

export function inventoryRowSort(rows: InventoryRow[]): InventoryRow[] {
  const rank: Record<string, number> = { out_of_stock: 0, low_stock: 1, in_stock: 2 };
  return rows.sort((a, b) => rank[a.stock_status] - rank[b.stock_status] || a.product_name.localeCompare(b.product_name));
}

/* ─────────────────────────── commissions ─────────────────────────── */

export async function buildCommissionEntries(sb: AgriSupabaseClient, entries: CommissionLedgerEntry[]): Promise<CommissionEntryView[]> {
  if (!entries.length) return [];
  const [profiles, orders, items] = await Promise.all([
    fetchProfiles(sb),
    unwrap<Pick<Order, 'id' | 'order_no' | 'farmer_id' | 'created_at'>[]>(
      sb.from('orders').select('id, order_no, farmer_id, created_at').in('id', Array.from(new Set(entries.map((e) => e.order_id)))),
    ),
    unwrap<Pick<OrderItem, 'id' | 'product_name' | 'pack_size' | 'qty' | 'line_total'>[]>(
      sb.from('order_items').select('id, product_name, pack_size, qty, line_total').in('id', Array.from(new Set(entries.map((e) => e.order_item_id)))),
    ),
  ]);
  const orderMap = indexById(orders);
  const itemMap = indexById(items);
  const profileMap = indexById(profiles);
  const farmerIds = Array.from(new Set(orders.map((o) => o.farmer_id)));
  const farmers = farmerIds.length
    ? await unwrap<Pick<Farmer, 'id' | 'profile_id'>[]>(sb.from('farmers').select('id, profile_id').in('id', farmerIds))
    : [];
  const farmerProfile = new Map(farmers.map((f) => [f.id, f.profile_id]));

  return entries.map((e) => {
    const order = orderMap.get(e.order_id);
    const item = itemMap.get(e.order_item_id);
    return {
      ...e,
      amount: Number(e.amount),
      order_no: order?.order_no ?? '—',
      order_date: order?.created_at ?? e.created_at,
      product_name: item?.product_name ?? '—',
      pack_size: item?.pack_size ?? '',
      qty: item?.qty ?? 0,
      line_total: Number(item?.line_total ?? 0),
      profile_name: profileMap.get(e.profile_id)?.full_name ?? '—',
      farmer_name: order ? profileMap.get(farmerProfile.get(order.farmer_id) ?? '')?.full_name ?? '—' : '—',
    };
  });
}

export function summariseCommission(entries: CommissionEntryView[]): CommissionSummary {
  const sum = (status?: CommissionStatus) =>
    round2(entries.filter((e) => !status || e.status === status).reduce((s, e) => s + Number(e.amount), 0));
  const earned = sum();
  const received = sum('received');
  return {
    earned,
    pending: sum('pending'),
    approved: sum('approved'),
    received,
    balance: round2(earned - received),
    entries,
  };
}

export async function fetchCommissionSummary(sb: AgriSupabaseClient, profileId: string, range: ReportRange = 'yearly'): Promise<CommissionSummary> {
  const entries = await unwrap<CommissionLedgerEntry[]>(
    sb.from('commission_ledger').select('*').eq('profile_id', profileId).gte('created_at', rangeStart(range).toISOString()).order('created_at', { ascending: false }),
  );
  return summariseCommission(await buildCommissionEntries(sb, entries));
}

/* ─────────────────────────── visits / queries / consultations ─────────────────────────── */

export async function enrichVisitReports(sb: AgriSupabaseClient, reports: VisitReport[]): Promise<VisitReportRow[]> {
  if (!reports.length) return [];
  const [profiles, villages] = await Promise.all([fetchProfiles(sb), fetchVillages(sb)]);
  const profileMap = indexById(profiles);
  const villageMap = indexById(villages);
  return reports.map((r) => {
    const profile = profileMap.get(r.profile_id);
    return {
      ...r,
      village_name: villageMap.get(r.village_id)?.name ?? 'Unknown village',
      profile_name: profile?.full_name ?? 'Unknown',
      profile_role: (profile?.role ?? r.role) as Role,
    };
  });
}

export async function enrichVisitSchedules(sb: AgriSupabaseClient, schedules: VisitSchedule[]): Promise<VisitScheduleRow[]> {
  if (!schedules.length) return [];
  const [profiles, villages, reports] = await Promise.all([
    fetchProfiles(sb),
    fetchVillages(sb),
    unwrap<Pick<VisitReport, 'profile_id' | 'village_id' | 'visit_date'>[]>(sb.from('visit_reports').select('profile_id, village_id, visit_date')),
  ]);
  const profileMap = indexById(profiles);
  const villageMap = indexById(villages);
  return schedules.map((s) => {
    const profile = profileMap.get(s.profile_id);
    return {
      ...s,
      village: s.village_id ? villageMap.get(s.village_id) ?? null : null,
      profile_name: profile?.full_name ?? 'Unknown',
      role: (profile?.role ?? 'agronomist') as Role,
      has_report: reports.some((r) => r.profile_id === s.profile_id && r.village_id === s.village_id && r.visit_date === s.scheduled_date),
    };
  });
}

export async function enrichQueries(sb: AgriSupabaseClient, queries: FarmerQuery[]): Promise<QueryRow[]> {
  if (!queries.length) return [];
  const [profiles, villages, farmers] = await Promise.all([
    fetchProfiles(sb),
    fetchVillages(sb),
    unwrap<Pick<Farmer, 'id' | 'profile_id' | 'village_id'>[]>(
      sb.from('farmers').select('id, profile_id, village_id').in('id', Array.from(new Set(queries.map((q) => q.farmer_id)))),
    ),
  ]);
  const profileMap = indexById(profiles);
  const villageMap = indexById(villages);
  const farmerMap = indexById(farmers);
  return queries.map((q) => {
    const farmer = farmerMap.get(q.farmer_id);
    const fp = farmer ? profileMap.get(farmer.profile_id) : undefined;
    return {
      ...q,
      farmer_name: fp?.full_name ?? 'Unknown farmer',
      farmer_phone: fp?.phone ?? '',
      village_name: q.village_id ? villageMap.get(q.village_id)?.name ?? null : null,
      resolved_by_name: q.resolved_by ? profileMap.get(q.resolved_by)?.full_name ?? null : null,
    };
  });
}

export async function enrichConsultations(sb: AgriSupabaseClient, consultations: Consultation[]): Promise<ConsultationRow[]> {
  if (!consultations.length) return [];
  const [profiles, villages, farmers] = await Promise.all([
    fetchProfiles(sb),
    fetchVillages(sb),
    unwrap<Pick<Farmer, 'id' | 'profile_id' | 'village_id'>[]>(
      sb.from('farmers').select('id, profile_id, village_id').in('id', Array.from(new Set(consultations.map((c) => c.farmer_id)))),
    ),
  ]);
  const profileMap = indexById(profiles);
  const villageMap = indexById(villages);
  const farmerMap = indexById(farmers);
  return consultations.map((c) => {
    const farmer = farmerMap.get(c.farmer_id);
    const fp = farmer ? profileMap.get(farmer.profile_id) : undefined;
    return {
      ...c,
      farmer_name: fp?.full_name ?? 'Unknown farmer',
      farmer_phone: fp?.phone ?? '',
      village_name: farmer ? villageMap.get(farmer.village_id)?.name ?? null : null,
      assigned_agronomist_name: c.assigned_agronomist_id ? profileMap.get(c.assigned_agronomist_id)?.full_name ?? null : null,
    };
  });
}

export async function enrichAttendance(sb: AgriSupabaseClient, rows: Attendance[]): Promise<AttendanceRow[]> {
  if (!rows.length) return [];
  const profiles = await fetchProfiles(sb);
  const profileMap = indexById(profiles);
  return rows.map((a) => {
    const p = profileMap.get(a.profile_id);
    return { ...a, profile_name: p?.full_name ?? 'Unknown', role: (p?.role ?? 'channel_partner') as Role };
  });
}

export async function enrichLedger(
  sb: AgriSupabaseClient,
  rows: { id: string; variant_id: string; type: StockLedgerRow['type']; qty: number; order_id: string | null; note: string | null; created_by: string | null; created_at: string }[],
): Promise<StockLedgerRow[]> {
  if (!rows.length) return [];
  const [profiles, variants, orders] = await Promise.all([
    fetchProfiles(sb),
    unwrap<{ id: string; product_id: string; pack_size: string }[]>(
      sb.from('product_variants').select('id, product_id, pack_size').in('id', Array.from(new Set(rows.map((r) => r.variant_id)))),
    ),
    rows.some((r) => r.order_id)
      ? unwrap<Pick<Order, 'id' | 'order_no'>[]>(
          sb.from('orders').select('id, order_no').in('id', Array.from(new Set(rows.map((r) => r.order_id).filter((x): x is string => !!x)))),
        )
      : Promise.resolve([]),
  ]);
  const productIds = Array.from(new Set(variants.map((v) => v.product_id)));
  const products = productIds.length
    ? await unwrap<{ id: string; name: string }[]>(sb.from('products').select('id, name').in('id', productIds))
    : [];
  const productMap = new Map(products.map((p) => [p.id, p.name]));
  const variantMap = indexById(variants);
  const orderMap = indexById(orders);
  const profileMap = indexById(profiles);
  return rows.map((l) => {
    const variant = variantMap.get(l.variant_id);
    const productName = variant ? productMap.get(variant.product_id) ?? 'Unknown product' : 'Unknown product';
    return {
      ...l,
      product_name: productName,
      pack_size: variant?.pack_size ?? '',
      variant_label: `${productName} · ${variant?.pack_size ?? ''}`,
      created_by_name: l.created_by ? profileMap.get(l.created_by)?.full_name ?? null : null,
      order_no: l.order_id ? orderMap.get(l.order_id)?.order_no ?? null : null,
    };
  });
}

export function currentSeasonInfo() {
  const cur = getCurrentSeason();
  return { season: cur.season, year: cur.year, label: `${cur.season} ${cur.year}` };
}
