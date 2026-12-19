import {
  ACTIVE_ORDER_STATUSES,
  FALLBACK_PRODUCT_IMAGE,
  MAX_VILLAGES_PER_AGRONOMIST,
  ORDER_SOURCES,
  ORDER_STATUSES,
  addDays,
  monthShort,
  rangeStart,
  round2,
  stockStatusFor,
  toDateKey,
  type AdminDashboardData,
  type AdminUserInput,
  type AgronomistDashboardData,
  type AppNotification,
  type Attendance,
  type CommissionLedgerEntry,
  type Consultation,
  type CpDashboardData,
  type CpFarmerInsight,
  type Farmer,
  type FarmerCrop,
  type FarmerDashboardData,
  type FarmerQuery,
  type InventoryRow,
  type MonthlyPoint,
  type Order,
  type OrderItem,
  type Product,
  type ProductVariant,
  type Profile,
  type QueryRow,
  type Role,
  type UserRow,
  type VariantInput,
  type Village,
  type VisitReport,
  type VisitSchedule,
} from '@agriconnect/shared';
import type {
  AdminCropInput,
  AdminProblemInput,
  AdminSolutionInput,
  AdminStageInput,
  AgriApi,
  VillageInput,
} from './api-contract';
import type { AgriSupabaseClient } from './supabase-client';
import {
  currentSeasonInfo,
  enrichConsultations,
  enrichFarmers,
  enrichOrders,
  enrichQueries,
  enrichVisitSchedules,
  fetchCommissionSummary,
  fetchInventoryRows,
  fetchProfiles,
  fetchVillages,
  indexById,
  isSaleStatus,
  lower,
  maybe,
  unwrap,
} from './supabase-helpers';

type AdminPart = Pick<AgriApi, 'dashboard' | 'admin'>;

function uuid(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function monthlySeries(orders: Pick<Order, 'created_at' | 'status' | 'total'>[], months = 6): MonthlyPoint[] {
  const now = new Date();
  const points: MonthlyPoint[] = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    const inMonth = orders.filter((o) => {
      const t = new Date(o.created_at);
      return t >= start && t < end;
    });
    points.push({
      month: `${monthShort(start)} ${String(start.getFullYear()).slice(2)}`,
      orders: inMonth.length,
      sales: round2(inMonth.filter((o) => isSaleStatus(o.status)).reduce((s, o) => s + Number(o.total), 0)),
    });
  }
  return points;
}

const isActiveOrder = (status: string) => (ACTIVE_ORDER_STATUSES as readonly string[]).includes(status);
const isDelivered = (status: string) => status === 'delivered' || status === 'payment_confirmed';

export function createAdminApi(sb: AgriSupabaseClient): AdminPart {
  /* ─────────────────────────── dashboards ─────────────────────────── */

  async function farmerDashboard(profileId: string): Promise<FarmerDashboardData> {
    const farmerRow = await maybe<Farmer>(sb.from('farmers').select('*').eq('profile_id', profileId).maybeSingle());
    if (!farmerRow) throw new Error('Farmer profile not found for this account');
    const [item] = await enrichFarmers(sb, [farmerRow]);
    if (!item) throw new Error('Farmer profile could not be loaded');
    const today = toDateKey();
    const [rawOrders, pendingQueries, consultations, schedules, notifications] = await Promise.all([
      unwrap<Order[]>(sb.from('orders').select('*').eq('farmer_id', farmerRow.id).order('created_at', { ascending: false })),
      unwrap<{ id: string }[]>(sb.from('queries').select('id').eq('farmer_id', farmerRow.id).neq('status', 'resolved')),
      unwrap<Consultation[]>(sb.from('consultations').select('*').eq('farmer_id', farmerRow.id).in('status', ['requested', 'scheduled'])),
      unwrap<VisitSchedule[]>(
        sb.from('visit_schedules').select('*').eq('village_id', farmerRow.village_id).eq('status', 'planned').gte('scheduled_date', today).order('scheduled_date', { ascending: true }).limit(5),
      ),
      unwrap<{ id: string }[]>(sb.from('notifications').select('id').eq('profile_id', profileId).eq('is_read', false)),
    ]);
    const orders = await enrichOrders(sb, rawOrders);
    const purchases = orders.filter((o) => o.status !== 'cancelled' && o.status !== 'rejected');
    const enrichedConsultations = await enrichConsultations(sb, consultations);
    const enrichedSchedules = await enrichVisitSchedules(sb, schedules);
    return {
      farmer: item,
      total_orders: purchases.length,
      pending_orders: purchases.filter((o) => isActiveOrder(o.status)).length,
      fulfilled_orders: purchases.filter((o) => isDelivered(o.status)).length,
      open_queries: pendingQueries.length,
      upcoming_consultation: enrichedConsultations.sort((a, b) => a.preferred_date.localeCompare(b.preferred_date))[0] ?? null,
      recent_orders: orders.slice(0, 4),
      channel_partner: item.channel_partner,
      village: item.village,
      next_visit: enrichedSchedules[0] ?? null,
      unread_notifications: notifications.length,
    };
  }

  async function cpDashboard(profileId: string): Promise<CpDashboardData> {
    const [villages, rawFarmers, orders, profiles, crops, allFarmerCrops, commission, attendance, notifications] = await Promise.all([
      fetchVillages(sb),
      unwrap<Farmer[]>(sb.from('farmers').select('*').eq('channel_partner_id', profileId)),
      unwrap<Order[]>(sb.from('orders').select('*').eq('channel_partner_id', profileId)),
      fetchProfiles(sb),
      unwrap<{ id: string; name: string }[]>(sb.from('crops').select('id, name')),
      unwrap<FarmerCrop[]>(sb.from('farmer_crops').select('*')),
      fetchCommissionSummary(sb, profileId, 'yearly'),
      maybe<Attendance>(sb.from('attendance').select('*').eq('profile_id', profileId).eq('date', toDateKey()).maybeSingle()),
      unwrap<{ id: string }[]>(sb.from('notifications').select('id').eq('profile_id', profileId).eq('is_read', false)),
    ]);
    const myVillages = villages.filter((v) => v.assigned_channel_partner_id === profileId);
    const villageIds = myVillages.map((v) => v.id);
    const farmers = await enrichFarmers(sb, rawFarmers);
    const activeFarmers = farmers.filter((f) => f.is_active && f.profile.is_active);
    const profileMap = indexById(profiles);
    const cropMap = new Map(crops.map((c) => [c.id, c.name]));
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    // Season start mirrors shared seasonStart() — use the earliest current-season crop marker.
    const season = currentSeasonInfo();
    const seasonMonth = season.season === 'Kharif' ? 5 : season.season === 'Rabi' ? 10 : 3;
    const seasonStartDate = season.season === 'Rabi' && new Date().getMonth() + 1 <= 3
      ? new Date(season.year - 1, 10, 1)
      : new Date(season.year, seasonMonth, 1);

    const idle: CpFarmerInsight[] = [];
    for (const f of activeFarmers) {
      const own = orders.filter((o) => o.farmer_id === f.id && o.status !== 'cancelled' && o.status !== 'rejected');
      const inSeason = own.filter((o) => new Date(o.created_at) >= seasonStartDate);
      if (inSeason.length > 0) continue;
      const last = own.map((o) => o.created_at).sort().reverse()[0] ?? null;
      idle.push({
        farmer_id: f.id,
        farmer_name: f.profile.full_name,
        village_name: f.village?.name ?? '—',
        phone: f.profile.phone,
        total_orders: own.length,
        last_order_at: last,
        days_since_last_order: last ? Math.max(0, Math.round((Date.now() - new Date(last).getTime()) / 86400000)) : null,
        reason: own.length === 0 ? 'never_purchased' : 'no_orders_this_season',
      });
    }
    idle.sort((a, b) => (b.days_since_last_order ?? 9999) - (a.days_since_last_order ?? 9999));

    const villageWise = myVillages.map((v) => {
      const vOrders = orders.filter((o) => o.village_id === v.id);
      return {
        village_id: v.id,
        village_name: v.name,
        farmers: farmers.filter((f) => f.village_id === v.id).length,
        orders: vOrders.length,
        sales: round2(vOrders.filter((o) => isSaleStatus(o.status)).reduce((s, o) => s + Number(o.total), 0)),
      };
    });

    const cropCounts = new Map<string, number>();
    for (const f of activeFarmers) {
      const names = new Set(
        allFarmerCrops
          .filter((fc) => fc.farmer_id === f.id && fc.season === season.season && fc.year === season.year)
          .map((fc) => cropMap.get(fc.crop_id))
          .filter((n): n is string => !!n),
      );
      for (const name of names) cropCounts.set(name, (cropCounts.get(name) ?? 0) + 1);
    }

    const today = toDateKey();
    const rawSchedules = await unwrap<VisitSchedule[]>(sb.from('visit_schedules').select('*').eq('scheduled_date', today));
    const todayVisits = (await enrichVisitSchedules(sb, rawSchedules)).filter(
      (s) => s.profile_id === profileId || villageIds.includes(s.village_id),
    );

    return {
      total_farmers: farmers.length,
      active_farmers: activeFarmers.length,
      inactive_farmers: farmers.length - activeFarmers.length,
      orders_placed: orders.length,
      orders_delivered: orders.filter((o) => isDelivered(o.status)).length,
      orders_pending: orders.filter((o) => isActiveOrder(o.status)).length,
      idle_farmers: idle,
      village_wise: villageWise,
      crop_wise: Array.from(cropCounts.entries()).map(([crop, count]) => ({ crop, farmers: count })).sort((a, b) => b.farmers - a.farmers),
      month_wise: monthlySeries(orders),
      commission,
      today_attendance: attendance,
      today_visits: todayVisits,
      unread_notifications: notifications.length,
      current_season: season,
    };
  }

  async function agronomistDashboard(profileId: string): Promise<AgronomistDashboardData> {
    const today = toDateKey();
    const [links, villages, profiles, farmers, orders, schedules, rawQueries, commission, attendance, notifications] = await Promise.all([
      unwrap<{ village_id: string }[]>(sb.from('agronomist_villages').select('village_id').eq('agronomist_id', profileId)),
      fetchVillages(sb),
      fetchProfiles(sb),
      unwrap<Farmer[]>(sb.from('farmers').select('*')),
      unwrap<Order[]>(sb.from('orders').select('*')),
      unwrap<VisitSchedule[]>(sb.from('visit_schedules').select('*').eq('profile_id', profileId).order('scheduled_date', { ascending: true })),
      unwrap<FarmerQuery[]>(sb.from('queries').select('*').neq('status', 'resolved').order('created_at', { ascending: false })),
      fetchCommissionSummary(sb, profileId, 'yearly'),
      maybe<Attendance>(sb.from('attendance').select('*').eq('profile_id', profileId).eq('date', today).maybeSingle()),
      unwrap<{ id: string }[]>(sb.from('notifications').select('id').eq('profile_id', profileId).eq('is_read', false)),
    ]);
    const villageIds = links.map((l) => l.village_id);
    const profileMap = indexById(profiles);
    const villageRows = villages
      .filter((v) => villageIds.includes(v.id))
      .map((v) => ({
        ...v,
        channel_partner: v.assigned_channel_partner_id ? profileMap.get(v.assigned_channel_partner_id) ?? null : null,
        farmers: farmers.filter((f) => f.village_id === v.id && f.is_active).length,
      }));

    const cpMap = new Map<string, { profile: Profile; villages: string[]; farmers: number; orders: number }>();
    for (const v of villageRows) {
      const cpId = v.assigned_channel_partner_id;
      const cpProfile = cpId ? profileMap.get(cpId) : undefined;
      if (!cpId || !cpProfile) continue;
      const entry = cpMap.get(cpId) ?? { profile: cpProfile, villages: [], farmers: 0, orders: 0 };
      entry.villages.push(v.name);
      entry.farmers += v.farmers;
      entry.orders += orders.filter((o) => o.village_id === v.id).length;
      cpMap.set(cpId, entry);
    }

    const villageOrders = orders.filter((o) => (o.village_id ? villageIds.includes(o.village_id) : false));
    const todayScheduleRaw = schedules.find((s) => s.scheduled_date === today) ?? null;
    const [todaySchedule] = todayScheduleRaw ? await enrichVisitSchedules(sb, [todayScheduleRaw]) : [null];
    const openQueries = await enrichQueries(sb, rawQueries);

    return {
      villages: villageRows,
      cps: Array.from(cpMap.values()),
      total_farmers: farmers.filter((f) => villageIds.includes(f.village_id) && f.is_active).length,
      total_orders: villageOrders.length,
      orders_pending: villageOrders.filter((o) => isActiveOrder(o.status)).length,
      visits_planned: schedules.filter((s) => s.status === 'planned' && s.scheduled_date >= today).length,
      visits_completed: schedules.filter((s) => s.status === 'completed').length,
      today_schedule: todaySchedule ?? null,
      commission,
      open_queries: openQueries.length,
      recent_queries: openQueries.slice(0, 5),
      today_attendance: attendance,
      unread_notifications: notifications.length,
    };
  }

  async function adminDashboard(): Promise<AdminDashboardData> {
    const today = toDateKey();
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
    const [
      orders,
      items,
      variants,
      products,
      categories,
      profiles,
      farmers,
      villages,
      ledger,
      rawQueries,
      rawConsultations,
      attendanceToday,
      inventory,
    ] = await Promise.all([
      unwrap<Order[]>(sb.from('orders').select('*').order('created_at', { ascending: false })),
      unwrap<OrderItem[]>(sb.from('order_items').select('*')),
      unwrap<ProductVariant[]>(sb.from('product_variants').select('*')),
      unwrap<Product[]>(sb.from('products').select('*')),
      unwrap<{ id: string; name: string }[]>(sb.from('categories').select('id, name')),
      fetchProfiles(sb),
      unwrap<Farmer[]>(sb.from('farmers').select('*')),
      fetchVillages(sb),
      unwrap<CommissionLedgerEntry[]>(sb.from('commission_ledger').select('*')),
      unwrap<FarmerQuery[]>(sb.from('queries').select('*').neq('status', 'resolved').order('created_at', { ascending: false })),
      unwrap<Consultation[]>(sb.from('consultations').select('*').in('status', ['requested', 'scheduled']).order('preferred_date', { ascending: true })),
      unwrap<{ profile_id: string }[]>(sb.from('attendance').select('profile_id').eq('date', today).not('check_in_at', 'is', null)),
      fetchInventoryRows(sb),
    ]);

    const profileMap = indexById(profiles);
    const variantMap = indexById(variants);
    const productMap = indexById(products);
    const categoryMap = new Map(categories.map((c) => [c.id, c.name]));
    const salesOrders = orders.filter((o) => isSaleStatus(o.status));
    const monthOrders = orders.filter((o) => o.created_at >= monthStart);
    const activeFarmers = farmers.filter((f) => f.is_active && profileMap.get(f.profile_id)?.is_active);

    const statusCounts = new Map<string, number>();
    for (const o of orders) statusCounts.set(o.status, (statusCounts.get(o.status) ?? 0) + 1);

    const categorySales = new Map<string, number>();
    const productSales = new Map<string, { qty: number; sales: number }>();
    const saleOrderIds = new Set(salesOrders.map((o) => o.id));
    for (const item of items) {
      if (!saleOrderIds.has(item.order_id)) continue;
      const variant = variantMap.get(item.variant_id);
      const product = variant ? productMap.get(variant.product_id) : undefined;
      const category = (product?.category_id ? categoryMap.get(product.category_id) : undefined) ?? 'Other';
      categorySales.set(category, (categorySales.get(category) ?? 0) + Number(item.line_total));
      const prev = productSales.get(item.product_name) ?? { qty: 0, sales: 0 };
      productSales.set(item.product_name, { qty: prev.qty + item.qty, sales: prev.sales + Number(item.line_total) });
    }

    const pendingQueries = await enrichQueries(sb, rawQueries);
    const upcomingConsultations = await enrichConsultations(sb, rawConsultations);
    const recentOrders = await enrichOrders(sb, orders.slice(0, 6));
    const staff = profiles.filter((p) => (p.role === 'channel_partner' || p.role === 'agronomist') && p.is_active);
    const checkedIn = new Set(attendanceToday.map((a) => a.profile_id));

    return {
      kpis: {
        total_farmers: farmers.length,
        active_farmers: activeFarmers.length,
        total_orders: orders.length,
        orders_this_month: monthOrders.length,
        revenue_total: round2(salesOrders.reduce((s, o) => s + Number(o.total), 0)),
        revenue_this_month: round2(
          monthOrders.filter((o) => isSaleStatus(o.status)).reduce((s, o) => s + Number(o.total), 0),
        ),
        pending_orders: orders.filter((o) => isActiveOrder(o.status)).length,
        cod_pending_amount: round2(
          salesOrders.filter((o) => o.payment_status === 'pending').reduce((s, o) => s + Number(o.total), 0),
        ),
        low_stock_count: inventory.filter((i) => i.stock_status === 'low_stock' && i.is_active).length,
        out_of_stock_count: inventory.filter((i) => i.stock_status === 'out_of_stock' && i.is_active).length,
        open_queries: pendingQueries.length,
        total_commission_paid: round2(ledger.filter((e) => e.status === 'received').reduce((s, e) => s + Number(e.amount), 0)),
        pending_commission: round2(ledger.filter((e) => e.status !== 'received').reduce((s, e) => s + Number(e.amount), 0)),
        active_cps: profiles.filter((p) => p.role === 'channel_partner' && p.is_active).length,
        active_agronomists: profiles.filter((p) => p.role === 'agronomist' && p.is_active).length,
        villages_covered: villages.filter((v) => v.is_active).length,
      },
      orders_by_status: ORDER_STATUSES.map((status) => ({ status, count: statusCounts.get(status) ?? 0 })).filter((s) => s.count > 0),
      sales_by_month: monthlySeries(orders, 6),
      sales_by_category: Array.from(categorySales.entries())
        .map(([category, sales]) => ({ category, sales: round2(sales) }))
        .sort((a, b) => b.sales - a.sales),
      sales_by_source: ORDER_SOURCES.map((source) => {
        const rows = orders.filter((o) => o.source === source);
        return {
          source,
          count: rows.length,
          sales: round2(rows.filter((o) => isSaleStatus(o.status)).reduce((s, o) => s + Number(o.total), 0)),
        };
      }),
      top_products: Array.from(productSales.entries())
        .map(([product_name, v]) => ({ product_name, qty: v.qty, sales: round2(v.sales) }))
        .sort((a, b) => b.sales - a.sales)
        .slice(0, 5),
      low_stock: inventory.filter((i) => i.stock_status !== 'in_stock' && i.is_active).slice(0, 6),
      recent_orders: recentOrders,
      pending_queries: pendingQueries.slice(0, 5),
      upcoming_consultations: upcomingConsultations.slice(0, 5),
      today_attendance: { checked_in: checkedIn.size, total_staff: staff.length },
    };
  }

  /* ─────────────────────────── users ─────────────────────────── */

  async function listUsers(role?: Role): Promise<UserRow[]> {
    const order: Record<Role, number> = { admin: 0, channel_partner: 1, agronomist: 2, farmer: 3 };
    const [profiles, villages, links, farmers] = await Promise.all([
      fetchProfiles(sb),
      fetchVillages(sb),
      unwrap<{ agronomist_id: string; village_id: string }[]>(sb.from('agronomist_villages').select('agronomist_id, village_id')),
      unwrap<Farmer[]>(sb.from('farmers').select('*')),
    ]);
    const villageMap = indexById(villages);
    return profiles
      .filter((p) => (role ? p.role === role : true))
      .map((p) => {
        const villagesForUser =
          p.role === 'channel_partner'
            ? villages.filter((v) => v.assigned_channel_partner_id === p.id).map((v) => ({ id: v.id, name: v.name }))
            : p.role === 'agronomist'
              ? links
                  .filter((l) => l.agronomist_id === p.id)
                  .map((l) => villageMap.get(l.village_id))
                  .filter((v): v is Village => !!v)
                  .map((v) => ({ id: v.id, name: v.name }))
              : [];
        const farmer = p.role === 'farmer' ? farmers.find((f) => f.profile_id === p.id) : undefined;
        return {
          ...p,
          villages: villagesForUser,
          meta: farmer ? `Farmer · ${villageMap.get(farmer.village_id)?.name ?? '—'}` : undefined,
        };
      })
      .sort((a, b) => order[a.role] - order[b.role] || a.full_name.localeCompare(b.full_name));
  }

  async function createUser(input: AdminUserInput): Promise<Profile> {
    const email = input.email.trim().toLowerCase();
    const phone = input.phone.trim();
    const profiles = await fetchProfiles(sb);
    if (profiles.some((p) => lower(p.email) === email)) throw new Error('A user with this email already exists');
    if (profiles.some((p) => p.phone === phone)) throw new Error('A user with this phone number already exists');
    const villageIds = Array.from(new Set(input.village_ids ?? []));
    if (input.role === 'agronomist' && villageIds.length > MAX_VILLAGES_PER_AGRONOMIST) {
      throw new Error(`An agronomist can be assigned at most ${MAX_VILLAGES_PER_AGRONOMIST} villages`);
    }
    const profile = await unwrap<Profile>(
      sb
        .from('profiles')
        .insert({
          id: uuid(),
          role: input.role,
          full_name: input.full_name.trim(),
          phone,
          email,
          avatar_url: null,
          is_active: true,
          language: 'en',
        })
        .select('*')
        .single(),
    );
    if (input.role === 'agronomist' && villageIds.length) {
      await unwrap(sb.from('agronomist_villages').insert(villageIds.map((village_id) => ({ agronomist_id: profile.id, village_id }))));
      await sb.rpc('generate_visit_timetable', { p_agronomist_id: profile.id, p_start_date: toDateKey(), p_days: 14 });
    }
    await sb.from('notifications').insert({
      profile_id: profile.id,
      title: 'Welcome to AgriConnect',
      body: 'Your staff account has been created. You can now log in with your email and password.',
      type: 'registration',
    });
    return profile;
  }

  async function setUserActive(profileId: string, isActive: boolean): Promise<void> {
    const profile = await maybe<Profile>(sb.from('profiles').select('*').eq('id', profileId).maybeSingle());
    if (!profile) throw new Error('User profile not found');
    if (profile.role === 'admin') throw new Error('Admin accounts cannot be deactivated');
    await unwrap(sb.from('profiles').update({ is_active: isActive }).eq('id', profileId));
    if (profile.role === 'farmer') {
      await unwrap(sb.from('farmers').update({ is_active: isActive }).eq('profile_id', profileId));
    }
  }

  async function updateUser(profileId: string, patch: Partial<Pick<Profile, 'full_name' | 'phone' | 'email'>>): Promise<void> {
    const profile = await maybe<Profile>(sb.from('profiles').select('*').eq('id', profileId).maybeSingle());
    if (!profile) throw new Error('User profile not found');
    const update: Partial<Pick<Profile, 'full_name' | 'phone' | 'email'>> = {};
    const profiles = await fetchProfiles(sb);
    if (patch.email !== undefined) {
      const email = lower(patch.email);
      if (email && profiles.some((p) => p.id !== profileId && lower(p.email) === email)) throw new Error('Email is already in use');
      update.email = email || null;
    }
    if (patch.phone !== undefined) {
      if (!/^[6-9]\d{9}$/.test(patch.phone)) throw new Error('Enter a valid 10-digit mobile number');
      if (profiles.some((p) => p.id !== profileId && p.phone === patch.phone)) throw new Error('Phone number is already in use');
      update.phone = patch.phone;
    }
    if (patch.full_name !== undefined) update.full_name = patch.full_name.trim();
    if (Object.keys(update).length) await unwrap(sb.from('profiles').update(update).eq('id', profileId));
  }

  async function setAgronomistVillages(agronomistId: string, villageIds: string[]): Promise<void> {
    const agro = await maybe<Profile>(sb.from('profiles').select('*').eq('id', agronomistId).maybeSingle());
    if (!agro || agro.role !== 'agronomist') throw new Error('Selected user is not an agronomist');
    const unique = Array.from(new Set(villageIds));
    if (unique.length > MAX_VILLAGES_PER_AGRONOMIST) {
      throw new Error(`An agronomist can supervise at most ${MAX_VILLAGES_PER_AGRONOMIST} villages`);
    }
    const villages = await fetchVillages(sb);
    for (const vid of unique) {
      if (!villages.some((v) => v.id === vid)) throw new Error('One of the selected villages does not exist');
    }
    await unwrap(sb.from('agronomist_villages').delete().eq('agronomist_id', agronomistId));
    if (unique.length) {
      await unwrap(sb.from('agronomist_villages').insert(unique.map((village_id) => ({ agronomist_id: agronomistId, village_id }))));
      await sb.rpc('generate_visit_timetable', { p_agronomist_id: agronomistId, p_start_date: toDateKey(), p_days: 14 });
    }
    await sb.from('notifications').insert({
      profile_id: agronomistId,
      title: 'Villages assigned',
      body: `You are now supervising ${unique.length} village(s). Your visit timetable has been updated.`,
      type: 'visit',
    });
  }

  /* ─────────────────────────── villages ─────────────────────────── */

  async function saveVillage(input: VillageInput): Promise<Village> {
    const data = {
      name: input.name.trim(),
      taluka: input.taluka.trim(),
      district: input.district.trim(),
      state: input.state.trim(),
      pincode: input.pincode.trim(),
      assigned_channel_partner_id: input.assigned_channel_partner_id || null,
      is_active: input.is_active ?? true,
    };
    if (data.assigned_channel_partner_id) {
      const cp = await maybe<Profile>(sb.from('profiles').select('*').eq('id', data.assigned_channel_partner_id).maybeSingle());
      if (!cp || cp.role !== 'channel_partner') throw new Error('Selected channel partner is invalid');
    }
    if (input.id) {
      return unwrap<Village>(sb.from('villages').update(data).eq('id', input.id).select('*').single());
    }
    return unwrap<Village>(sb.from('villages').insert(data).select('*').single());
  }

  /* ─────────────────────────── catalog & crops ─────────────────────────── */

  function invalidate(): void {
    // Hook for realtime/query invalidation if needed in the future.
  }

  const admin: AdminPart['admin'] = {
    listUsers,
    createUser,
    setUserActive,
    updateUser,
    setAgronomistVillages,

    saveVillage,
    async setVillageActive(villageId, isActive) {
      await unwrap(sb.from('villages').update({ is_active: isActive }).eq('id', villageId));
    },
    async assignVillageCp(villageId, cpId) {
      if (cpId) {
        const cp = await maybe<Profile>(sb.from('profiles').select('*').eq('id', cpId).maybeSingle());
        if (!cp || cp.role !== 'channel_partner') throw new Error('Selected channel partner is invalid');
      }
      await unwrap(sb.from('villages').update({ assigned_channel_partner_id: cpId }).eq('id', villageId));
      await unwrap(sb.from('farmers').update({ channel_partner_id: cpId }).eq('village_id', villageId));
    },

    async saveCategory(input) {
      const name = input.name.trim();
      if (!name) throw new Error('Category name is required');
      if (input.parent_id === input.id && input.id) throw new Error('A category cannot be its own parent');
      if (input.id) {
        return unwrap(sb.from('categories').update({ name, parent_id: input.parent_id || null }).eq('id', input.id).select('*').single());
      }
      return unwrap(sb.from('categories').insert({ name, parent_id: input.parent_id || null }).select('*').single());
    },

    async saveBrand(input) {
      const name = input.name.trim();
      if (!name) throw new Error('Brand name is required');
      if (input.id) {
        return unwrap(sb.from('brands').update({ name, logo_url: input.logo_url ?? null }).eq('id', input.id).select('*').single());
      }
      return unwrap(sb.from('brands').insert({ name, logo_url: input.logo_url ?? null }).select('*').single());
    },

    async deleteBrand(brandId) {
      const used = await sb.from('products').select('id').eq('brand_id', brandId).limit(1);
      if (used.error) throw new Error(used.error.message);
      if (used.data && used.data.length) throw new Error('This brand is used by one or more products. Reassign those products first.');
      await unwrap(sb.from('brands').delete().eq('id', brandId));
    },

    async saveProduct(input) {
      if (!input.name.trim()) throw new Error('Product name is required');
      const images = (input.images ?? []).map((i) => i.trim()).filter(Boolean);
      const base = {
        name: input.name.trim(),
        brand_id: input.brand_id || null,
        category_id: input.category_id || null,
        description: input.description.trim(),
        composition: input.composition.trim(),
        specifications: input.specifications.trim(),
        usage_instructions: input.usage_instructions.trim(),
        recommended_dosage: input.recommended_dosage.trim(),
        images: images.length ? images : [FALLBACK_PRODUCT_IMAGE],
        is_active: input.is_active,
      };
      const product = input.id
        ? await unwrap<Product>(sb.from('products').update(base).eq('id', input.id).select('*').single())
        : await unwrap<Product>(sb.from('products').insert(base).select('*').single());
      const clean = (list: string[] | undefined) => Array.from(new Set((list ?? []).map((t) => t.trim()).filter(Boolean)));
      for (const [table, list] of [
        ['product_crops', clean(input.crops)],
        ['product_pests', clean(input.pests)],
        ['product_diseases', clean(input.diseases)],
      ] as const) {
        await unwrap(sb.from(table).delete().eq('product_id', product.id));
        if (list.length) {
          await unwrap(sb.from(table).insert(list.map((name) => ({ product_id: product.id, name }))));
        }
      }
      return product;
    },

    async setProductActive(productId, isActive) {
      await unwrap(sb.from('products').update({ is_active: isActive }).eq('id', productId));
    },

    async saveVariant(input: VariantInput) {
      const product = await maybe<Product>(sb.from('products').select('*').eq('id', input.product_id).maybeSingle());
      if (!product) throw new Error('Product not found');
      const pack = input.pack_size.trim();
      if (!pack) throw new Error('Pack size is required');
      if (!(input.price > 0)) throw new Error('Price must be greater than zero');
      if (input.id) {
        const variant = await unwrap<ProductVariant>(
          sb.from('product_variants').update({ pack_size: pack, price: input.price, is_active: input.is_active }).eq('id', input.id).select('*').single(),
        );
        if (input.low_stock_threshold !== undefined) {
          await unwrap(sb.from('inventory').update({ low_stock_threshold: input.low_stock_threshold }).eq('variant_id', variant.id));
        }
        return variant;
      }
      const variant = await unwrap<ProductVariant>(
        sb.from('product_variants').insert({ product_id: input.product_id, pack_size: pack, price: input.price, is_active: input.is_active }).select('*').single(),
      );
      const opening = Math.max(0, Math.trunc(input.opening_stock ?? 0));
      await unwrap(
        sb.from('inventory').insert({
          variant_id: variant.id,
          available_qty: opening,
          reserved_qty: 0,
          low_stock_threshold: input.low_stock_threshold ?? 20,
        }),
      );
      if (opening > 0) {
        await sb.from('stock_ledger').insert({
          variant_id: variant.id,
          type: 'received',
          qty: opening,
          order_id: null,
          note: 'Opening stock',
          created_by: null,
        });
      }
      return variant;
    },

    async setVariantActive(variantId, isActive) {
      await unwrap(sb.from('product_variants').update({ is_active: isActive }).eq('id', variantId));
    },

    async saveCrop(input: AdminCropInput) {
      const name = input.name.trim();
      if (!name) throw new Error('Crop name is required');
      const image_url = input.image_url.trim() || FALLBACK_PRODUCT_IMAGE;
      if (input.id) {
        return unwrap(sb.from('crops').update({ name, image_url }).eq('id', input.id).select('*').single());
      }
      return unwrap(sb.from('crops').insert({ name, image_url }).select('*').single());
    },

    async saveCropStage(input: AdminStageInput) {
      if (!input.name.trim()) throw new Error('Stage name is required');
      if (input.id) {
        return unwrap(sb.from('crop_stages').update({ name: input.name.trim(), order_index: input.order_index }).eq('id', input.id).select('*').single());
      }
      return unwrap(sb.from('crop_stages').insert({ crop_id: input.crop_id, name: input.name.trim(), order_index: input.order_index }).select('*').single());
    },

    async deleteCropStage(stageId) {
      await unwrap(sb.from('crop_stages').delete().eq('id', stageId));
    },

    async saveCropProblem(input: AdminProblemInput) {
      if (!input.name.trim()) throw new Error('Problem name is required');
      if (input.id) {
        return unwrap(sb.from('crop_problems').update({ name: input.name.trim(), description: input.description.trim() }).eq('id', input.id).select('*').single());
      }
      return unwrap(sb.from('crop_problems').insert({ stage_id: input.stage_id, name: input.name.trim(), description: input.description.trim() }).select('*').single());
    },

    async deleteCropProblem(problemId) {
      await unwrap(sb.from('crop_problems').delete().eq('id', problemId));
    },

    async saveCropSolution(input: AdminSolutionInput) {
      if (!input.per_acre_dose.trim()) throw new Error('Per-acre dose is required');
      if (input.id) {
        return unwrap(
          sb.from('crop_solutions').update({ product_id: input.product_id || null, per_acre_dose: input.per_acre_dose.trim(), note: input.note.trim() }).eq('id', input.id).select('*').single(),
        );
      }
      return unwrap(
        sb.from('crop_solutions').insert({ problem_id: input.problem_id, product_id: input.product_id || null, per_acre_dose: input.per_acre_dose.trim(), note: input.note.trim() }).select('*').single(),
      );
    },

    async deleteCropSolution(solutionId) {
      await unwrap(sb.from('crop_solutions').delete().eq('id', solutionId));
    },

    async addFarmerCrop(farmerId, cropId, season, year) {
      const exists = await sb.from('farmer_crops').select('crop_id').eq('farmer_id', farmerId).eq('crop_id', cropId).eq('season', season).eq('year', year).limit(1);
      if (exists.error) throw new Error(exists.error.message);
      if (exists.data && exists.data.length) throw new Error('This crop is already added for the selected season');
      await unwrap(sb.from('farmer_crops').insert({ farmer_id: farmerId, crop_id: cropId, season, year }));
    },

    async removeFarmerCrop(farmerId, cropId) {
      await unwrap(sb.from('farmer_crops').delete().eq('farmer_id', farmerId).eq('crop_id', cropId));
    },

    async resetDemo() {
      throw new Error('Reset is only available in demo mode.');
    },
  };

  void addDays;
  void stockStatusFor;
  void rangeStart;
  void invalidate;
  void enrichVisitSchedules;
  void notificationsNoop;
  return {
    dashboard: { farmer: farmerDashboard, cp: cpDashboard, agronomist: agronomistDashboard, admin: adminDashboard },
    admin,
  };
}

const notificationsNoop = (_n: AppNotification[]) => null;

export type { InventoryRow };
