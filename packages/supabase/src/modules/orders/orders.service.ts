import type { OrderWithRelations, PlaceOrderInput, Profile } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../SupabaseClient';
import { hasValidLimit, lower, paginateRows } from '../../SupabaseHelpers';
import type { OrderListParams, OrdersContract } from './orders.contract';
import { createOrdersRepository } from './orders.repository';

export type OrdersService = OrdersContract;

/**
 * Business operations for orders (the .NET Service / use-case layer).
 *
 * Calls the repository for data access, uses the RPCs for writes, and returns
 * ready-to-display models (`OrderWithRelations`).
 */
export function createOrdersService(sb: AgriSupabaseClient): OrdersService {
  const repo = createOrdersRepository(sb);

  /**
   * Lists orders filtered by the caller's params, with farmer/village names, items and
   * history attached. Search matches order number, farmer name/phone and village.
   * Used by the admin orders table, Channel Partner/agronomist order lists and farmer "My orders".
   */
  async function listOrders(params: OrderListParams = {}): Promise<OrderWithRelations[]> {
    const search = lower(params.search).trim();
    const rows = await repo.listOrderRows(params);
    const enriched = await repo.enrichOrderRows(rows);
    if (!search) {
      // Repository already applied range() when a positive limit was given;
      // apply an offset-only slice here for callers that paginate by offset.
      return hasValidLimit(params.limit) ? enriched : paginateRows(enriched, params);
    }
    const filtered = enriched.filter((o) =>
      [o.order_no, o.farmer_name, o.village_name, o.farmer_phone].map(lower).join(' ').includes(search),
    );
    return paginateRows(filtered, params);
  }

  /**
   * Loads one order with all display relations.
   * Used by the order detail screens and after every status change/place call.
   */
  const getOrderById = async (orderId: string): Promise<OrderWithRelations | null> => {
    const row = await repo.findOrderRowById(orderId);
    if (!row) return null;
    const [enriched] = await repo.enrichOrderRows([row]);
    return enriched ?? null;
  };

  const orders: OrdersService = {
    listOrders,
    getOrderById,

    /**
     * Places an order (farmer, Channel Partner or agronomist on behalf of a farmer) via `place_order` RPC
     * and returns the newly created order with relations. Used by checkout screens.
     */
    async placeOrder(input: PlaceOrderInput) {
      const orderId = await repo.placeOrderViaRpc(input);
      const order = await getOrderById(orderId);
      if (!order) throw new Error('Order was placed but could not be loaded');
      return order;
    },

    /**
     * Moves an order to a new status via `update_order_status` RPC and returns the fresh order.
     * Used by the admin order dialog and Channel Partner/agronomist order action screens.
     */
    async updateOrderStatusById(input) {
      await repo.updateOrderStatusViaRpc(input);
      const order = await getOrderById(input.orderId);
      if (!order) throw new Error('Order could not be loaded');
      return order;
    },

    /**
     * Cancels an order after checking who is allowed to cancel it:
     * farmer (own orders only), Channel Partner (own orders only), agronomist (villages they cover; admins pass).
     * Used by farmer/Channel Partner/agronomist order screens.
     */
    async cancelOrderById(orderId: string, reason: string, actor: Profile) {
      const order = await getOrderById(orderId);
      if (!order) throw new Error('Order not found');
      if (actor.role === 'farmer') {
        const farmerId = await repo.findFarmerIdByProfileId(actor.id);
        if (!farmerId || farmerId !== order.farmer_id) throw new Error('You can only cancel your own orders');
        if (!reason.trim()) throw new Error('Please provide a reason for cancellation');
      } else if (actor.role === 'channel_partner' && order.channel_partner_id !== actor.id) {
        throw new Error('This order is not assigned to you');
      } else if (actor.role === 'agronomist' && order.agronomist_id !== actor.id) {
        const villageIds = await repo.listVillageIdsByAgronomistId(actor.id);
        if (!order.village_id || !villageIds.includes(order.village_id)) {
          throw new Error('This order is not in your villages');
        }
      }
      const note =
        actor.role === 'farmer'
          ? `Cancellation requested by farmer: ${reason.trim()}`
          : `Cancelled by ${actor.full_name}: ${reason.trim()}`;
      return orders.updateOrderStatusById({ orderId, status: 'cancelled', note, actor });
    },
  };

  return orders;
}
