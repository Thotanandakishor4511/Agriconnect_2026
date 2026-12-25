import type {
  OrderSource,
  OrderStatus,
  OrderWithRelations,
  PaymentStatus,
  PlaceOrderInput,
  Profile,
} from '@agriconnect/shared';

/** Filters accepted when listing orders. */
export interface OrderListParams {
  farmerId?: string;
  channelPartnerId?: string;
  agronomistId?: string;
  placedByProfileId?: string;
  villageIds?: string[];
  statuses?: OrderStatus[];
  source?: OrderSource;
  paymentStatus?: PaymentStatus;
  search?: string;
  from?: string;
  to?: string;
  /** Maximum rows to return (server-side pagination when no text search is used). */
  limit?: number;
  /** Zero-based row offset for pagination. */
  offset?: number;
}

/** Input for changing an order's status. */
export interface UpdateOrderStatusInput {
  orderId: string;
  status: OrderStatus;
  note?: string;
  actor: Profile;
  paymentCollected?: boolean;
}

/** Order methods exposed as `AgriApi['orders']`. */
export interface OrdersContract {
  listOrders(params?: OrderListParams): Promise<OrderWithRelations[]>;
  getOrderById(orderId: string): Promise<OrderWithRelations | null>;
  placeOrder(input: PlaceOrderInput): Promise<OrderWithRelations>;
  updateOrderStatusById(input: UpdateOrderStatusInput): Promise<OrderWithRelations>;
  cancelOrderById(orderId: string, reason: string, actor: Profile): Promise<OrderWithRelations>;
}
