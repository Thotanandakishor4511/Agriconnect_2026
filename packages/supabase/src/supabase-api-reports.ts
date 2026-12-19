import {
  COMMISSION_STATUS_LABELS,
  ORDER_SOURCE_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  ROLE_LABELS,
  formatDate,
  rangeStart,
  round2,
  toDateKey,
  type CommissionLedgerEntry,
  type Farmer,
  type Order,
  type OrderItem,
  type Product,
  type ProductVariant,
  type Profile,
  type QueryRow,
  type ReportId,
  type ReportRange,
  type ReportResult,
  type VisitReport,
} from '@agriconnect/shared';
import type { AgriApi } from './api-contract';
import type { AgriSupabaseClient } from './supabase-client';
import {
  buildCommissionEntries,
  enrichFarmers,
  enrichOrders,
  enrichVisitReports,
  fetchInventoryRows,
  fetchProfiles,
  fetchVillages,
  indexById,
  unwrap,
} from './supabase-helpers';

type ReportsApi = Pick<AgriApi, 'reports'>;

export function createReportsApi(sb: AgriSupabaseClient): ReportsApi {
  async function get(reportId: ReportId, range: ReportRange = 'yearly'): Promise<ReportResult> {
    const start = rangeStart(range);
    const startIso = start.toISOString();
    const startKey = toDateKey(start);

    switch (reportId) {
      case 'farmers': {
        const raw = await unwrap<Farmer[]>(sb.from('farmers').select('*'));
        const farmers = await enrichFarmers(sb, raw);
        const rows = farmers
          .sort((a, b) => a.profile.full_name.localeCompare(b.profile.full_name))
          .map((f) => ({
            farmer: f.profile.full_name,
            phone: f.profile.phone,
            village: f.village?.name ?? '—',
            channel_partner: f.channel_partner?.full_name ?? 'Unassigned',
            agronomist: f.agronomist?.full_name ?? '—',
            crops: f.crops.join(', ') || '—',
            total_orders: f.total_orders,
            total_spent: f.total_spent,
            last_order: f.last_order_at ? formatDate(f.last_order_at) : 'Never',
            status: f.is_active && f.profile.is_active ? 'Active' : 'Inactive',
          }));
        return {
          id: reportId,
          title: 'Farmer Report',
          description: 'All registered farmers with their mapping, crop focus and lifetime purchase summary.',
          columns: [
            { key: 'farmer', label: 'Farmer' },
            { key: 'phone', label: 'Phone' },
            { key: 'village', label: 'Village' },
            { key: 'channel_partner', label: 'Channel Partner' },
            { key: 'agronomist', label: 'Agronomist' },
            { key: 'crops', label: 'Crops (season)' },
            { key: 'total_orders', label: 'Orders', align: 'right' },
            { key: 'total_spent', label: 'Total Spent (₹)', align: 'right' },
            { key: 'last_order', label: 'Last Order' },
            { key: 'status', label: 'Status' },
          ],
          rows,
        };
      }

      case 'orders': {
        const raw = await unwrap<Order[]>(sb.from('orders').select('*').gte('created_at', startIso).order('created_at', { ascending: false }));
        const orders = await enrichOrders(sb, raw);
        const rows = orders.map((o) => ({
          order_no: o.order_no,
          date: formatDate(o.created_at),
          farmer: o.farmer_name,
          village: o.village_name ?? '—',
          source: ORDER_SOURCE_LABELS[o.source],
          status: ORDER_STATUS_LABELS[o.status],
          payment: PAYMENT_STATUS_LABELS[o.payment_status],
          items: o.items.reduce((s, i) => s + i.qty, 0),
          total: Number(o.total),
        }));
        return {
          id: reportId,
          title: 'Order Report',
          description: 'Every order with source, fulfilment status and COD collection state.',
          columns: [
            { key: 'order_no', label: 'Order No' },
            { key: 'date', label: 'Date' },
            { key: 'farmer', label: 'Farmer' },
            { key: 'village', label: 'Village' },
            { key: 'source', label: 'Source' },
            { key: 'status', label: 'Status' },
            { key: 'payment', label: 'Payment' },
            { key: 'items', label: 'Qty', align: 'right' },
            { key: 'total', label: 'Total (₹)', align: 'right' },
          ],
          rows,
        };
      }

      case 'sales_by_product': {
        const orders = await unwrap<Order[]>(
          sb.from('orders').select('*').in('status', ['delivered', 'payment_confirmed', 'payment_pending']).gte('created_at', startIso),
        );
        const orderIds = orders.map((o) => o.id);
        const items = orderIds.length ? await unwrap<OrderItem[]>(sb.from('order_items').select('*').in('order_id', orderIds)) : [];
        const variants = await unwrap<ProductVariant[]>(sb.from('product_variants').select('*'));
        const products = await unwrap<Product[]>(sb.from('products').select('*'));
        const variantMap = indexById(variants);
        const productMap = indexById(products);
        const map = new Map<string, { product: string; pack: string; qty: number; orders: Set<string>; sales: number }>();
        for (const item of items) {
          const variant = variantMap.get(item.variant_id);
          const product = variant ? productMap.get(variant.product_id) : undefined;
          const productName = product?.name ?? item.product_name;
          const key = `${productName}|${item.pack_size}`;
          const entry = map.get(key) ?? { product: productName, pack: item.pack_size, qty: 0, orders: new Set<string>(), sales: 0 };
          entry.qty += item.qty;
          entry.orders.add(item.order_id);
          entry.sales += Number(item.line_total);
          map.set(key, entry);
        }
        const rows = Array.from(map.values())
          .sort((a, b) => b.sales - a.sales)
          .map((e) => ({ product: e.product, pack: e.pack, qty: e.qty, orders: e.orders.size, sales: round2(e.sales) }));
        return {
          id: reportId,
          title: 'Sales by Product',
          description: 'Delivered sales grouped by product and pack size for the selected period.',
          columns: [
            { key: 'product', label: 'Product' },
            { key: 'pack', label: 'Pack Size' },
            { key: 'qty', label: 'Qty Sold', align: 'right' },
            { key: 'orders', label: 'Orders', align: 'right' },
            { key: 'sales', label: 'Gross Sales (₹)', align: 'right' },
          ],
          rows,
        };
      }

      case 'cp_performance': {
        const [profiles, villages, farmers, orders, ledger] = await Promise.all([
          fetchProfiles(sb),
          fetchVillages(sb),
          unwrap<Farmer[]>(sb.from('farmers').select('*')),
          unwrap<Order[]>(sb.from('orders').select('*').gte('created_at', startIso)),
          unwrap<CommissionLedgerEntry[]>(sb.from('commission_ledger').select('*').gte('created_at', startIso)),
        ]);
        const rows = profiles
          .filter((p) => p.role === 'channel_partner')
          .map((cp) => {
            const cpVillages = villages.filter((v) => v.assigned_channel_partner_id === cp.id);
            const cpFarmers = farmers.filter((f) => f.channel_partner_id === cp.id);
            const cpOrders = orders.filter((o) => o.channel_partner_id === cp.id);
            const entries = ledger.filter((e) => e.profile_id === cp.id);
            return {
              cp: cp.full_name,
              villages: cpVillages.length,
              farmers: cpFarmers.length,
              orders: cpOrders.length,
              delivered: cpOrders.filter((o) => o.status === 'delivered' || o.status === 'payment_confirmed').length,
              sales: round2(
                cpOrders
                  .filter((o) => ['delivered', 'payment_confirmed', 'payment_pending'].includes(o.status))
                  .reduce((s, o) => s + Number(o.total), 0),
              ),
              commission_earned: round2(entries.reduce((s, e) => s + Number(e.amount), 0)),
              commission_received: round2(entries.filter((e) => e.status === 'received').reduce((s, e) => s + Number(e.amount), 0)),
            };
          });
        return {
          id: reportId,
          title: 'Channel Partner Performance',
          description: 'Village coverage, orders influenced, sales and commission settlement for each channel partner.',
          columns: [
            { key: 'cp', label: 'Channel Partner' },
            { key: 'villages', label: 'Villages', align: 'right' },
            { key: 'farmers', label: 'Farmers', align: 'right' },
            { key: 'orders', label: 'Orders', align: 'right' },
            { key: 'delivered', label: 'Delivered', align: 'right' },
            { key: 'sales', label: 'Sales Value (₹)', align: 'right' },
            { key: 'commission_earned', label: 'Commission Earned (₹)', align: 'right' },
            { key: 'commission_received', label: 'Commission Received (₹)', align: 'right' },
          ],
          rows,
        };
      }

      case 'agronomist_performance': {
        const [profiles, links, farmers, orders, reports, queries, ledger] = await Promise.all([
          fetchProfiles(sb),
          unwrap<{ agronomist_id: string; village_id: string }[]>(sb.from('agronomist_villages').select('agronomist_id, village_id')),
          unwrap<Farmer[]>(sb.from('farmers').select('*')),
          unwrap<Order[]>(sb.from('orders').select('*').gte('created_at', startIso)),
          unwrap<VisitReport[]>(sb.from('visit_reports').select('*').gte('visit_date', startKey)),
          unwrap<Pick<QueryRow, 'id' | 'status' | 'resolved_by' | 'created_at'>[]>(sb.from('queries').select('id, status, resolved_by, created_at').gte('created_at', startIso)),
          unwrap<CommissionLedgerEntry[]>(sb.from('commission_ledger').select('*').gte('created_at', startIso)),
        ]);
        const rows = profiles
          .filter((p) => p.role === 'agronomist')
          .map((agro) => {
            const villageIds = links.filter((l) => l.agronomist_id === agro.id).map((l) => l.village_id);
            const agroFarmers = farmers.filter((f) => villageIds.includes(f.village_id));
            const agroOrders = orders.filter((o) => (o.village_id ? villageIds.includes(o.village_id) : false));
            const agroReports = reports.filter((r) => r.profile_id === agro.id);
            return {
              agronomist: agro.full_name,
              villages: villageIds.length,
              farmers: agroFarmers.length,
              orders: agroOrders.length,
              delivered: agroOrders.filter((o) => o.status === 'delivered' || o.status === 'payment_confirmed').length,
              sales: round2(
                agroOrders
                  .filter((o) => ['delivered', 'payment_confirmed', 'payment_pending'].includes(o.status))
                  .reduce((s, o) => s + Number(o.total), 0),
              ),
              visits: agroReports.length,
              farmers_contacted: agroReports.reduce((s, r) => s + r.farmers_contacted, 0),
              queries_resolved: queries.filter((q) => q.resolved_by === agro.id && q.status === 'resolved').length,
              commission: round2(ledger.filter((e) => e.profile_id === agro.id).reduce((s, e) => s + Number(e.amount), 0)),
            };
          });
        return {
          id: reportId,
          title: 'Agronomist Performance',
          description: 'Supervision coverage, field visits, queries resolved and commission for each agronomist.',
          columns: [
            { key: 'agronomist', label: 'Agronomist' },
            { key: 'villages', label: 'Villages', align: 'right' },
            { key: 'farmers', label: 'Farmers', align: 'right' },
            { key: 'orders', label: 'Orders in Villages', align: 'right' },
            { key: 'delivered', label: 'Delivered', align: 'right' },
            { key: 'sales', label: 'Sales Value (₹)', align: 'right' },
            { key: 'visits', label: 'Visit Reports', align: 'right' },
            { key: 'farmers_contacted', label: 'Farmers Contacted', align: 'right' },
            { key: 'queries_resolved', label: 'Queries Resolved', align: 'right' },
            { key: 'commission', label: 'Commission (₹)', align: 'right' },
          ],
          rows,
        };
      }

      case 'field_activity': {
        const raw = await unwrap<VisitReport[]>(sb.from('visit_reports').select('*').gte('visit_date', startKey));
        const reports = await enrichVisitReports(sb, raw);
        reports.sort((a, b) => b.visit_date.localeCompare(a.visit_date));
        const rows = reports.map((r) => ({
          date: formatDate(r.visit_date),
          staff: r.profile_name,
          role: ROLE_LABELS[r.profile_role],
          village: r.village_name,
          farmers_contacted: r.farmers_contacted,
          new_registrations: r.new_registrations,
          orders_generated: r.orders_generated,
          issues: r.issues || 'None',
        }));
        return {
          id: reportId,
          title: 'Field Activity Report',
          description: 'Visit reports submitted by channel partners and agronomists in the selected period.',
          columns: [
            { key: 'date', label: 'Visit Date' },
            { key: 'staff', label: 'Staff' },
            { key: 'role', label: 'Role' },
            { key: 'village', label: 'Village' },
            { key: 'farmers_contacted', label: 'Farmers Contacted', align: 'right' },
            { key: 'new_registrations', label: 'New Registrations', align: 'right' },
            { key: 'orders_generated', label: 'Orders Generated', align: 'right' },
            { key: 'issues', label: 'Issues Reported' },
          ],
          rows,
        };
      }

      case 'inventory': {
        const inventory = (await fetchInventoryRows(sb)).sort((a, b) => a.product_name.localeCompare(b.product_name));
        const rows = inventory.map((i) => ({
          product: i.product_name,
          pack: i.pack_size,
          category: i.category_name ?? '—',
          available: i.available_qty,
          reserved: i.reserved_qty,
          threshold: i.low_stock_threshold,
          status: i.stock_status === 'in_stock' ? 'In Stock' : i.stock_status === 'low_stock' ? 'Low Stock' : 'Out of Stock',
          price: i.price,
          stock_value: round2(i.available_qty * i.price),
        }));
        return {
          id: reportId,
          title: 'Inventory Report',
          description: 'Current stock position for every product pack, including reserved quantity and stock value.',
          columns: [
            { key: 'product', label: 'Product' },
            { key: 'pack', label: 'Pack Size' },
            { key: 'category', label: 'Category' },
            { key: 'available', label: 'Available', align: 'right' },
            { key: 'reserved', label: 'Reserved', align: 'right' },
            { key: 'threshold', label: 'Low Stock Threshold', align: 'right' },
            { key: 'status', label: 'Status' },
            { key: 'price', label: 'Price (₹)', align: 'right' },
            { key: 'stock_value', label: 'Stock Value (₹)', align: 'right' },
          ],
          rows,
        };
      }

      case 'commissions': {
        const raw = await unwrap<CommissionLedgerEntry[]>(
          sb.from('commission_ledger').select('*').gte('created_at', startIso).order('created_at', { ascending: false }),
        );
        const entries = await buildCommissionEntries(sb, raw);
        const rows = entries.map((e) => ({
          date: formatDate(e.created_at),
          order_no: e.order_no,
          role: ROLE_LABELS[e.role],
          partner: e.profile_name,
          farmer: e.farmer_name,
          product: `${e.product_name} (${e.pack_size})`,
          amount: Number(e.amount),
          status: COMMISSION_STATUS_LABELS[e.status],
          settled_on: e.settled_at ? formatDate(e.settled_at) : '—',
        }));
        return {
          id: reportId,
          title: 'Commission Report',
          description: 'Commission ledger entries generated on delivered orders with their settlement status.',
          columns: [
            { key: 'date', label: 'Date' },
            { key: 'order_no', label: 'Order No' },
            { key: 'role', label: 'Role' },
            { key: 'partner', label: 'Partner' },
            { key: 'farmer', label: 'Farmer' },
            { key: 'product', label: 'Product' },
            { key: 'amount', label: 'Amount (₹)', align: 'right' },
            { key: 'status', label: 'Status' },
            { key: 'settled_on', label: 'Settled On' },
          ],
          rows,
        };
      }

      default:
        throw new Error('Unknown report');
    }
  }

  return { reports: { get } };
}

export type { Profile };
