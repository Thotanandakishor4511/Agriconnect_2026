import {
  ACTIVE_ORDER_STATUSES,
  ORDER_SOURCES,
  ORDER_STATUSES,
  getCurrentSeason,
  monthShort,
  round2,
  seasonStart,
  toDateKey,
  type AdminDashboardData,
  type AgronomistDashboardData,
  type ChannelPartnerDashboardData,
  type ChannelPartnerFarmerInsight,
  type FarmerDashboardData,
  type MonthlyPoint,
  type Order,
  type Profile,
} from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../SupabaseClient';
import { indexById, isSaleStatus } from '../../SupabaseHelpers';
import type { CommissionsRepository } from '../commissions/commissions.repository';
import type { ConsultationsRepository } from '../consultations/consultations.repository';
import type { FarmersRepository } from '../farmers/farmers.repository';
import type { InventoryRepository } from '../inventory/inventory.repository';
import type { OrdersRepository } from '../orders/orders.repository';
import type { QueriesRepository } from '../queries/queries.repository';
import type { VisitsRepository } from '../visits/visits.repository';
import type { DashboardContract } from './dashboard.contract';
import { createDashboardRepository } from './dashboard.repository';

/** Public dashboard contract (`AgriApi['dashboard']`). */
export type DashboardService = DashboardContract;

/** Repositories from other modules injected into the dashboard service. */
export type DashboardDependencies = {
  commissions: CommissionsRepository;
  consultations: ConsultationsRepository;
  farmers: FarmersRepository;
  inventory: InventoryRepository;
  orders: OrdersRepository;
  queries: QueriesRepository;
  visits: VisitsRepository;
};

/** Returns the current season code, year and display label (e.g. "kharif 2026"). */
function currentSeasonInfo() {
  const cur = getCurrentSeason();
  return { season: cur.season, year: cur.year, label: `${cur.season} ${cur.year}` };
}

/** Builds the last N months of order count + sale-value points for charts. */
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

/** True when an order status is still active (pending/in-progress). */
const isActiveOrder = (status: string) => (ACTIVE_ORDER_STATUSES as readonly string[]).includes(status);

/** True when an order status counts as delivered/sale. */
const isDelivered = (status: string) => status === 'delivered' || status === 'payment_confirmed';

/**
 * Business operations for role-specific dashboards. Reads raw data through
 * `dashboard.repository.ts` and assembles the dashboard view models.
 */
export function createDashboardService(
  sb: AgriSupabaseClient,
  deps: DashboardDependencies,
): DashboardService {
  const repo = createDashboardRepository(sb);

  /** Builds the farmer home dashboard from their orders, queries, consultations and visits. */
  async function getFarmerDashboardByProfileId(profileId: string): Promise<FarmerDashboardData> {
    const farmerRow = await repo.findFarmerByProfileId(profileId);
    if (!farmerRow) throw new Error('Farmer profile not found for this account');
    const [item] = await deps.farmers.enrichFarmerRows([farmerRow]);
    if (!item) throw new Error('Farmer profile could not be loaded');
    const today = toDateKey();
    const [rawOrders, pendingQueries, consultations, schedules, notifications] = await Promise.all([
      repo.listOrdersByFarmerId(farmerRow.id),
      repo.listUnresolvedQueryIdsByFarmerId(farmerRow.id),
      repo.listActiveConsultationsByFarmerId(farmerRow.id),
      repo.listPlannedVisitSchedulesForVillageId(farmerRow.village_id, today, 5),
      repo.listUnreadNotificationIdsByProfileId(profileId),
    ]);
    const orders = await deps.orders.enrichOrderRows(rawOrders);
    const purchases = orders.filter((o) => o.status !== 'cancelled' && o.status !== 'rejected');
    const enrichedConsultations = await deps.consultations.enrichConsultationRows(consultations);
    const enrichedSchedules = await deps.visits.enrichVisitScheduleRows(schedules);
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

  /** Builds the channel partner dashboard with village, crop, idle-farmer and visit insights. */
  async function getChannelPartnerDashboardByProfileId(profileId: string): Promise<ChannelPartnerDashboardData> {
    const season = currentSeasonInfo();
    const [villages, rawFarmers, orders, crops, commission, attendance, notifications] = await Promise.all([
      repo.listVillageRows(),
      repo.listFarmersByChannelPartnerId(profileId),
      repo.listOrdersByChannelPartnerId(profileId),
      repo.listCropIdNameRows(),
      deps.commissions.getCommissionSummaryForProfileById(profileId, 'yearly'),
      repo.findAttendanceByProfileIdAndDate(profileId, toDateKey()),
      repo.listUnreadNotificationIdsByProfileId(profileId),
    ]);
    const myVillages = villages.filter((v) => v.assigned_channel_partner_id === profileId);
    const villageIds = myVillages.map((v) => v.id);
    const [farmers, seasonFarmerCrops] = await Promise.all([
      deps.farmers.enrichFarmerRows(rawFarmers),
      repo.listFarmerCropRowsForFarmersAndSeason(
        rawFarmers.map((f) => f.id),
        season.season,
        season.year,
      ),
    ]);
    const activeFarmers = farmers.filter((f) => f.is_active && f.profile.is_active);
    const cropMap = new Map(crops.map((c) => [c.id, c.name]));
    // Season start must match shared seasonStart(): getCurrentSeason() already
    // rolls the Rabi year back for Jan-Mar, so no extra year shift is needed here.
    const seasonStartDate = seasonStart();

    const idle: ChannelPartnerFarmerInsight[] = [];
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
        seasonFarmerCrops
          .filter((fc) => fc.farmer_id === f.id)
          .map((fc) => cropMap.get(fc.crop_id))
          .filter((n): n is string => !!n),
      );
      for (const name of names) cropCounts.set(name, (cropCounts.get(name) ?? 0) + 1);
    }

    const today = toDateKey();
    const rawSchedules = await repo.listVisitSchedulesByDate(today);
    const todayVisits = (await deps.visits.enrichVisitScheduleRows(rawSchedules)).filter(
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
      crop_wise: Array.from(cropCounts.entries())
        .map(([crop, count]) => ({ crop, farmers: count }))
        .sort((a, b) => b.farmers - a.farmers),
      month_wise: monthlySeries(orders),
      commission,
      today_attendance: attendance,
      today_visits: todayVisits,
      unread_notifications: notifications.length,
      current_season: season,
    };
  }

  /** Builds the agronomist dashboard with supervised villages, Channel Partners, visits and queries. */
  async function getAgronomistDashboardByProfileId(profileId: string): Promise<AgronomistDashboardData> {
    const today = toDateKey();
    const [links, villages, schedules, rawQueries, commission, attendance, notifications] = await Promise.all([
      repo.listVillageIdsByAgronomistId(profileId),
      repo.listVillageRows(),
      repo.listVisitSchedulesByProfileId(profileId),
      repo.listOpenQueryRows(10),
      deps.commissions.getCommissionSummaryForProfileById(profileId, 'yearly'),
      repo.findAttendanceByProfileIdAndDate(profileId, today),
      repo.listUnreadNotificationIdsByProfileId(profileId),
    ]);
    const villageIds = links;
    const assignedVillages = villages.filter((v) => villageIds.includes(v.id));
    const [farmers, villageOrders, cpProfiles] = await Promise.all([
      repo.listFarmersByVillageIds(villageIds),
      repo.listOrdersByVillageIds(villageIds),
      repo.listProfileRowsByIds(assignedVillages.map((v) => v.assigned_channel_partner_id)),
    ]);
    const profileMap = indexById(cpProfiles);
    const villageRows = assignedVillages.map((v) => ({
      ...v,
      channel_partner: v.assigned_channel_partner_id ? profileMap.get(v.assigned_channel_partner_id) ?? null : null,
      farmers: farmers.filter((f) => f.village_id === v.id && f.is_active).length,
    }));

    const cpMap = new Map<string, { profile: Profile; villages: string[]; farmers: number; orders: number }>();
    for (const v of villageRows) {
      const channelPartnerId = v.assigned_channel_partner_id;
      const cpProfile = channelPartnerId ? profileMap.get(channelPartnerId) : undefined;
      if (!channelPartnerId || !cpProfile) continue;
      const entry = cpMap.get(channelPartnerId) ?? { profile: cpProfile, villages: [], farmers: 0, orders: 0 };
      entry.villages.push(v.name);
      entry.farmers += v.farmers;
      entry.orders += villageOrders.filter((o) => o.village_id === v.id).length;
      cpMap.set(channelPartnerId, entry);
    }

    const todayScheduleRaw = schedules.find((s) => s.scheduled_date === today) ?? null;
    const [todaySchedule] = todayScheduleRaw ? await deps.visits.enrichVisitScheduleRows([todayScheduleRaw]) : [null];
    const openQueries = await deps.queries.enrichQueryRows(rawQueries);

    return {
      villages: villageRows,
      channel_partners: Array.from(cpMap.values()),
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

  /** Builds the branch admin dashboard: KPIs, sales charts, stock alerts, pending work. */
  async function getAdminDashboard(): Promise<AdminDashboardData> {
    const rpcSummary = await repo.getAdminDashboardSummaryViaRpc();
    if (rpcSummary) {
      const [inventory, recentOrderRows, rawQueries, rawConsultations] = await Promise.all([
        deps.inventory.listInventoryStatusRows(),
        repo.listOrderRows(6),
        repo.listOpenQueryRows(5),
        repo.listPendingConsultationRows(5),
      ]);
      const [recentOrders, pendingQueries, upcomingConsultations] = await Promise.all([
        deps.orders.enrichOrderRows(recentOrderRows),
        deps.queries.enrichQueryRows(rawQueries),
        deps.consultations.enrichConsultationRows(rawConsultations),
      ]);
      return {
        kpis: rpcSummary.kpis,
        orders_by_status: rpcSummary.orders_by_status ?? [],
        sales_by_month: rpcSummary.sales_by_month ?? [],
        sales_by_category: rpcSummary.sales_by_category ?? [],
        sales_by_source: rpcSummary.sales_by_source ?? [],
        top_products: rpcSummary.top_products ?? [],
        low_stock: inventory.filter((i) => i.stock_status !== 'in_stock' && i.is_active).slice(0, 6),
        recent_orders: recentOrders,
        pending_queries: pendingQueries,
        upcoming_consultations: upcomingConsultations,
        today_attendance: rpcSummary.today_attendance,
      };
    }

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
      repo.listOrderRows(),
      repo.listOrderItemRows(),
      repo.listProductVariantRows(),
      repo.listProductRows(),
      repo.listCategoryRows(),
      repo.listProfileRows(),
      repo.listFarmerRows(),
      repo.listVillageRows(),
      repo.listCommissionLedgerRows(),
      repo.listOpenQueryRows(),
      repo.listPendingConsultationRows(),
      repo.listCheckedInAttendanceProfileIdsByDate(today),
      deps.inventory.listInventoryStatusRows(),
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

    const pendingQueries = await deps.queries.enrichQueryRows(rawQueries);
    const upcomingConsultations = await deps.consultations.enrichConsultationRows(rawConsultations);
    const recentOrders = await deps.orders.enrichOrderRows(orders.slice(0, 6));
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
        active_channel_partners: profiles.filter((p) => p.role === 'channel_partner' && p.is_active).length,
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

  return { getFarmerDashboardByProfileId, getChannelPartnerDashboardByProfileId, getAgronomistDashboardByProfileId, getAdminDashboard };
}
