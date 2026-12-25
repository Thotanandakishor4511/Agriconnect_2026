import type {
  Farmer,
  Order,
  OrderItem,
  OrderStatusHistory,
  OrderWithRelations,
  PlaceOrderInput,
} from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../SupabaseClient';
import { applyRange, fetchAllRows, fetchInChunks, fetchProfilesByIds, fetchVillages, hasValidLimit, indexById, maybe, unwrap } from '../../SupabaseHelpers';
import type { OrderListParams, UpdateOrderStatusInput } from './orders.contract';

/**
 * Data access for orders.
 *
 * This is the only file that talks to the `orders` tables and order RPCs.
 * Think of it as the .NET Repository: it returns database rows, not UI models.
 */
export function createOrdersRepository(sb: AgriSupabaseClient) {
  return {
    /**
     * Reads order rows filtered by farmer / Channel Partner / agronomist / status / date / search params.
     * Used by the orders list (admin table, Channel Partner & agronomist order lists, farmer "My orders").
     */
    async listOrderRows(params: OrderListParams = {}): Promise<Order[]> {
      let q = sb.from('orders').select('*');
      if (params.farmerId) q = q.eq('farmer_id', params.farmerId);
      if (params.channelPartnerId) q = q.eq('channel_partner_id', params.channelPartnerId);
      if (params.agronomistId) q = q.eq('agronomist_id', params.agronomistId);
      if (params.placedByProfileId) q = q.eq('placed_by_profile_id', params.placedByProfileId);
      if (params.villageIds) q = q.in('village_id', params.villageIds);
      if (params.statuses?.length) q = q.in('status', params.statuses);
      if (params.source) q = q.eq('source', params.source);
      if (params.paymentStatus) q = q.eq('payment_status', params.paymentStatus);
      if (params.from) q = q.gte('created_at', new Date(params.from).toISOString());
      if (params.to) q = q.lte('created_at', new Date(new Date(params.to).getTime() + 86399999).toISOString());
      const ordered = q.order('created_at', { ascending: false });
      // Paginate in SQL when no joined-field text search is requested; searches
      // are filtered after enrichment so matching stays identical.
      if (!params.search?.trim()) {
        if (hasValidLimit(params.limit)) return unwrap<Order[]>(applyRange(ordered, params));
        return fetchAllRows<Order>((from, to) => ordered.range(from, to));
      }
      return fetchAllRows<Order>((from, to) => ordered.range(from, to));
    },

    /** Loads one raw order row by id (before names/items/history are attached). Returns null if missing. */
    async findOrderRowById(orderId: string): Promise<Order | null> {
      return maybe<Order>(sb.from('orders').select('*').eq('id', orderId).maybeSingle());
    },

    /**
     * Creates an order through the `place_order` SQL RPC.
     * The RPC checks stock, reserves it, creates the order + items and returns the new order id.
     */
    async placeOrderViaRpc(input: PlaceOrderInput): Promise<string> {
      return unwrap<string>(
        sb.rpc('place_order', {
          p_farmer_id: input.farmerId,
          p_source: input.source,
          p_items: input.items.map((i) => ({ variantId: i.variantId, qty: i.qty })),
          p_delivery_address: input.deliveryAddress ?? null,
          p_note: input.note ?? null,
          p_placed_by: input.placedByProfileId,
        }),
        'Order could not be placed',
      );
    },

    /**
     * Changes an order's status through the `update_order_status` SQL RPC.
     * The RPC enforces valid transitions and handles stock, history, notifications and commissions.
     */
    async updateOrderStatusViaRpc(input: UpdateOrderStatusInput): Promise<void> {
      await unwrap(
        sb.rpc('update_order_status', {
          p_order_id: input.orderId,
          p_status: input.status,
          p_note: input.note ?? null,
          p_changed_by: input.actor.id,
          p_payment_collected: input.paymentCollected ?? null,
        }),
        'Status could not be updated',
      );
    },

    /** Finds the farmer id linked to a profile (used when a farmer cancels their own order). */
    async findFarmerIdByProfileId(profileId: string): Promise<string | null> {
      const farmer = await maybe<{ id: string }>(
        sb.from('farmers').select('id').eq('profile_id', profileId).maybeSingle(),
      );
      return farmer?.id ?? null;
    },

    /** Lists the village ids covered by an agronomist (used to check cancel permission). */
    async listVillageIdsByAgronomistId(agronomistId: string): Promise<string[]> {
      const links = await unwrap<{ village_id: string }[]>(
        sb.from('agronomist_villages').select('village_id').eq('agronomist_id', agronomistId),
      );
      return links.map((l) => l.village_id);
    },

    /**
     * Attaches farmer/village/partner names, line items (with product image)
     * and status history to raw orders for display.
     */
    async enrichOrderRows(orders: Order[]): Promise<OrderWithRelations[]> {
      if (!orders.length) return [];
      const ids = orders.map((o) => o.id);
      const farmerIds = Array.from(new Set(orders.map((o) => o.farmer_id)));
      const [villages, items, history, farmers] = await Promise.all([
        fetchVillages(sb),
        fetchInChunks(ids, (chunk) =>
          unwrap<OrderItem[]>(sb.from('order_items').select('*').in('order_id', chunk)),
        ),
        fetchInChunks(ids, (chunk) =>
          unwrap<OrderStatusHistory[]>(
            sb.from('order_status_history').select('*').in('order_id', chunk).order('created_at', { ascending: true }),
          ),
        ),
        fetchInChunks(farmerIds, (chunk) =>
          unwrap<Pick<Farmer, 'id' | 'profile_id'>[]>(
            sb.from('farmers').select('id, profile_id').in('id', chunk),
          ),
        ),
      ]);
      const farmerProfile = new Map(farmers.map((f) => [f.id, f.profile_id]));
      const profileIds = [
        ...farmers.map((f) => f.profile_id),
        ...orders.map((o) => o.placed_by_profile_id),
        ...orders.map((o) => o.channel_partner_id),
        ...orders.map((o) => o.agronomist_id),
      ];
      const variantIds = Array.from(new Set(items.map((i) => i.variant_id)));
      const [profiles, variants] = await Promise.all([
        fetchProfilesByIds(sb, profileIds),
        fetchInChunks(variantIds, (chunk) =>
          unwrap<{ id: string; product_id: string }[]>(
            sb.from('product_variants').select('id, product_id').in('id', chunk),
          ),
        ),
      ]);
      const profileMap = indexById(profiles);
      const villageMap = indexById(villages);

      const productIds = Array.from(new Set(variants.map((v) => v.product_id)));
      const products = await fetchInChunks(productIds, (chunk) =>
        unwrap<{ id: string; images: string[] }[]>(
          sb.from('products').select('id, images').in('id', chunk),
        ),
      );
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
    },
  };
}

export type OrdersRepository = ReturnType<typeof createOrdersRepository>;
