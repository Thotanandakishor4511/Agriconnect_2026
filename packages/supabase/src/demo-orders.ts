import {
  COMMISSION_STATUS_LABELS,
  ORDER_STATUS_LABELS,
  ORDER_TRANSITIONS,
  canTransition,
  computeOrderTotals,
  formatCurrency,
  rangeStart,
  round2,
  stockStatusFor,
  toDateKey,
  type CommissionEntryView,
  type CommissionLedgerEntry,
  type CommissionRole,
  type CommissionRule,
  type CommissionStatus,
  type CommissionSummary,
  type InventoryRow,
  type Order,
  type OrderItem,
  type OrderStatus,
  type OrderWithRelations,
  type PlaceOrderInput,
  type Profile,
  type ReportRange,
  type StockLedgerRow,
} from '@agriconnect/shared';
import type {
  CommissionListParams,
  CommissionRuleInput,
  OrderListParams,
  StockAdjustInput,
  UpdateOrderStatusInput,
} from './api-contract';
import { ApiError, DemoCore, isSaleStatus } from './demo-core';

const lower = (v: string | null | undefined) => (v ?? '').toLowerCase();

/** Paths used to drive seeded orders to their target status through valid transitions. */
export const STATUS_PATHS: Record<OrderStatus, OrderStatus[]> = {
  new: [],
  under_review: ['under_review'],
  on_hold: ['on_hold'],
  accepted: ['under_review', 'accepted'],
  processing: ['under_review', 'accepted', 'processing'],
  ready_for_delivery: ['under_review', 'accepted', 'processing', 'ready_for_delivery'],
  out_for_delivery: ['under_review', 'accepted', 'processing', 'ready_for_delivery', 'out_for_delivery'],
  delivered: ['under_review', 'accepted', 'processing', 'ready_for_delivery', 'out_for_delivery', 'delivered'],
  payment_pending: ['under_review', 'accepted', 'processing', 'ready_for_delivery', 'out_for_delivery', 'payment_pending'],
  payment_confirmed: ['under_review', 'accepted', 'processing', 'ready_for_delivery', 'out_for_delivery', 'payment_pending', 'payment_confirmed'],
  rejected: ['rejected'],
  cancelled: ['cancelled'],
};

const STATUS_NOTIFICATIONS: Partial<Record<OrderStatus, (orderNo: string) => { title: string; body: string }>> = {
  under_review: (no) => ({ title: 'Order under review', body: `Order ${no} is being reviewed by the branch team.` }),
  on_hold: (no) => ({ title: 'Order put on hold', body: `Order ${no} has been put on hold. The branch team will contact you if needed.` }),
  accepted: (no) => ({ title: 'Order accepted', body: `Order ${no} has been accepted and will move to processing shortly.` }),
  processing: (no) => ({ title: 'Order is being processed', body: `Order ${no} is being packed and processed.` }),
  ready_for_delivery: (no) => ({ title: 'Order ready for delivery', body: `Order ${no} is packed and ready for delivery.` }),
  out_for_delivery: (no) => ({ title: 'Order out for delivery', body: `Order ${no} is out for delivery today. Please keep cash ready for COD payment.` }),
  delivered: (no) => ({ title: 'Order delivered', body: `Order ${no} was delivered successfully. Payment collected in cash. Thank you for choosing AgriConnect.` }),
  payment_pending: (no) => ({ title: 'Order delivered — payment pending', body: `Order ${no} has been delivered. Please pay the COD amount to your Channel Partner.` }),
  payment_confirmed: (no) => ({ title: 'Payment confirmed', body: `COD payment for order ${no} has been collected. Thank you!` }),
  rejected: (no) => ({ title: 'Order rejected', body: `Order ${no} was rejected. Any reserved stock has been released.` }),
  cancelled: (no) => ({ title: 'Order cancelled', body: `Order ${no} has been cancelled.` }),
};

export class DemoOrders extends DemoCore {
  /* ─────────────────────────── orders ─────────────────────────── */

  protected toOrderWithRelations(order: Order): OrderWithRelations {
    const farmer = this.db.farmers.find((f) => f.id === order.farmer_id);
    const farmerProfile = this.profileById(farmer?.profile_id);
    const village = this.villageById(order.village_id);
    const items: OrderItem[] = this.db.orderItems
      .filter((i) => i.order_id === order.id)
      .map((i) => {
        const variant = this.db.variants.find((v) => v.id === i.variant_id);
        const product = this.productById(variant?.product_id);
        return { ...i, image_url: product?.images[0] ?? null };
      });
    const history = this.db.orderHistory
      .filter((h) => h.order_id === order.id)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
    return {
      ...order,
      farmer_name: farmerProfile?.full_name ?? 'Unknown farmer',
      farmer_phone: farmerProfile?.phone ?? '',
      village_name: village?.name ?? null,
      placed_by_name: this.profileById(order.placed_by_profile_id)?.full_name ?? null,
      channel_partner_name: this.profileById(order.channel_partner_id)?.full_name ?? null,
      agronomist_name: this.profileById(order.agronomist_id)?.full_name ?? null,
      items,
      history,
    };
  }

  override listOrders(params: OrderListParams = {}): OrderWithRelations[] {
    const search = lower(params.search).trim();
    const cpOrderIds = params.cpId
      ? new Set(this.db.orders.filter((o) => o.channel_partner_id === params.cpId).map((o) => o.id))
      : null;
    const agroVillages = params.agronomistId ? this.agroVillages(params.agronomistId) : null;
    const fromTs = params.from ? new Date(params.from).getTime() : null;
    const toTs = params.to ? new Date(params.to).getTime() + 86399999 : null;

    const rows = this.db.orders
      .filter((o) => (params.farmerId ? o.farmer_id === params.farmerId : true))
      .filter((o) => (cpOrderIds ? cpOrderIds.has(o.id) : true))
      .filter((o) => (agroVillages ? (o.village_id ? agroVillages.includes(o.village_id) : false) : true))
      .filter((o) => (params.placedByProfileId ? o.placed_by_profile_id === params.placedByProfileId : true))
      .filter((o) => (params.villageIds ? (o.village_id ? params.villageIds.includes(o.village_id) : false) : true))
      .filter((o) => (params.statuses?.length ? params.statuses.includes(o.status) : true))
      .filter((o) => (params.source ? o.source === params.source : true))
      .filter((o) => (params.paymentStatus ? o.payment_status === params.paymentStatus : true))
      .filter((o) => {
        if (fromTs === null) return true;
        const ts = new Date(o.created_at).getTime();
        return ts >= fromTs && (toTs === null || ts <= toTs);
      })
      .map((o) => this.toOrderWithRelations(o))
      .filter((o) => {
        if (!search) return true;
        return (
          lower(o.order_no).includes(search) ||
          lower(o.farmer_name).includes(search) ||
          lower(o.village_name).includes(search) ||
          lower(o.farmer_phone).includes(search)
        );
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return params.limit ? rows.slice(0, params.limit) : rows;
  }

  getOrder(orderId: string): OrderWithRelations | null {
    const order = this.db.orders.find((o) => o.id === orderId);
    return order ? this.toOrderWithRelations(order) : null;
  }

  protected nextOrderNo(at: string): string {
    const prefix = `AGRI-${toDateKey(at).replace(/-/g, '')}-`;
    const count = this.db.orders.filter((o) => o.order_no.startsWith(prefix)).length;
    return `${prefix}${String(count + 1).padStart(4, '0')}`;
  }

  /** Places an order atomically: validates stock, snapshots prices, reserves stock and writes history. */
  placeOrder(input: PlaceOrderInput, opts: { at?: string; silent?: boolean } = {}): OrderWithRelations {
    const at = opts.at ?? this.nowIso();
    const silent = opts.silent ?? false;
    const farmer = this.farmerById(input.farmerId);
    // Inactive farmers cannot place new orders; historical seed replay is exempt.
    if (!farmer.is_active && !silent) throw new ApiError('This farmer account is inactive');
    const farmerProfile = this.requireProfile(farmer.profile_id);
    const placer = this.requireProfile(input.placedByProfileId);

    if (input.source === 'farmer' && placer.id !== farmer.profile_id) {
      throw new ApiError('You can only place orders for your own account');
    }
    if (input.source === 'channel_partner' && farmer.channel_partner_id !== placer.id) {
      throw new ApiError('This farmer is not assigned to you');
    }
    if (input.source === 'agronomist' && !this.agroVillages(placer.id).includes(farmer.village_id)) {
      throw new ApiError('This farmer is not in your assigned villages');
    }
    if (!input.items.length) throw new ApiError('Your cart is empty');

    // Merge duplicate lines, then validate every line before mutating any state.
    const merged = new Map<string, number>();
    for (const item of input.items) {
      if (!Number.isInteger(item.qty) || item.qty <= 0) throw new ApiError('Quantity must be a positive whole number');
      merged.set(item.variantId, (merged.get(item.variantId) ?? 0) + item.qty);
    }

    const lines: { variantId: string; productName: string; packSize: string; unitPrice: number; qty: number; lineTotal: number }[] = [];
    for (const [variantId, qty] of merged) {
      const variant = this.variantById(variantId);
      const product = this.productById(variant.product_id);
      if (!variant.is_active || !product || !product.is_active) throw new ApiError('One of the products in your cart is no longer available');
      const inv = this.invByVariant(variantId);
      if (inv.available_qty < qty) {
        throw new ApiError(
          inv.available_qty <= 0
            ? `${product.name} (${variant.pack_size}) is out of stock`
            : `Only ${inv.available_qty} pack(s) of ${product.name} (${variant.pack_size}) available`,
        );
      }
      lines.push({
        variantId,
        productName: product.name,
        packSize: variant.pack_size,
        unitPrice: variant.price,
        qty,
        lineTotal: variant.price * qty,
      });
    }

    const totals = computeOrderTotals(lines.map((l) => ({ price: l.unitPrice, qty: l.qty })));
    const orderId = this.id('ord');
    const orderNo = this.nextOrderNo(at);
    const order: Order = {
      id: orderId,
      order_no: orderNo,
      source: input.source,
      farmer_id: farmer.id,
      placed_by_profile_id: placer.id,
      channel_partner_id: farmer.channel_partner_id,
      agronomist_id: this.agroOfVillage(farmer.village_id),
      status: 'new',
      payment_status: 'pending',
      subtotal: totals.subtotal,
      discount: totals.discount,
      total: totals.total,
      delivery_address: input.deliveryAddress?.trim() || farmer.address,
      village_id: farmer.village_id,
      is_on_hold: false,
      created_at: at,
    };
    this.db.orders.push(order);

    for (const line of lines) {
      this.db.orderItems.push({
        id: this.id('oi'),
        order_id: orderId,
        variant_id: line.variantId,
        product_name: line.productName,
        pack_size: line.packSize,
        unit_price: line.unitPrice,
        qty: line.qty,
        line_total: line.lineTotal,
      });
      const inv = this.invByVariant(line.variantId);
      inv.available_qty -= line.qty;
      inv.reserved_qty += line.qty;
      inv.updated_at = at;
      this.db.stockLedger.push({
        id: this.id('sl'),
        variant_id: line.variantId,
        type: 'reserved',
        qty: line.qty,
        order_id: orderId,
        note: `Reserved for order ${orderNo}`,
        created_by: placer.id,
        created_at: at,
      });
    }

    const placedNote =
      input.source === 'farmer'
        ? 'Order placed by farmer'
        : input.source === 'channel_partner'
          ? `Placed by Channel Partner ${placer.full_name}`
          : `Placed by Agronomist ${placer.full_name}`;
    this.db.orderHistory.push({
      id: this.id('oh'),
      order_id: orderId,
      status: 'new',
      changed_by: placer.id,
      note: input.note?.trim() ? `${placedNote} — ${input.note.trim()}` : placedNote,
      created_at: at,
    });

    if (!silent) {
      const farmerTitle = 'Order placed successfully';
      const farmerBody = `${orderNo} (${formatCurrency(order.total)}) has been received and is under review by the branch team.`;
      if (placer.id === farmer.profile_id) {
        this.notify(farmer.profile_id, farmerTitle, farmerBody, 'order', at);
      } else {
        this.notify(farmer.profile_id, farmerTitle, `${placer.full_name} placed ${orderNo} (${formatCurrency(order.total)}) on your behalf.`, 'order', at);
        this.notify(placer.id, farmerTitle, `Order ${orderNo} for ${farmerProfile.full_name} (${formatCurrency(order.total)}) has been placed.`, 'order', at);
      }
      if (order.channel_partner_id && order.channel_partner_id !== placer.id) {
        this.notify(
          order.channel_partner_id,
          'New order received',
          `Order ${orderNo} from ${farmerProfile.full_name} (${formatCurrency(order.total)}) is waiting for review.`,
          'order',
          at,
        );
      }
      if (order.agronomist_id && order.agronomist_id !== placer.id) {
        this.notify(
          order.agronomist_id,
          'New order in your village',
          `Order ${orderNo} for ${farmerProfile.full_name} (${formatCurrency(order.total)}) was placed from ${this.villageById(order.village_id)?.name ?? 'your village'}.`,
          'order',
          at,
        );
      }
    }
    return this.toOrderWithRelations(order);
  }

  protected resolveCommissionRule(role: CommissionRole, productId: string | null, categoryId: string | null): CommissionRule | null {
    const active = this.db.commissionRules.filter((r) => r.role === role && r.is_active);
    const productRule = active.find((r) => r.product_id && r.product_id === productId);
    if (productRule) return productRule; // product-specific wins
    const categoryRule = active.find((r) => !r.product_id && r.category_id && r.category_id === categoryId);
    if (categoryRule) return categoryRule; // then category
    return active.find((r) => !r.product_id && !r.category_id) ?? null; // then global default
  }

  /** Idempotent commission generation for a delivered order. Returns newly created entries. */
  protected calculateCommissionForOrder(orderId: string, at: string, actorId: string | null, silent = false): CommissionLedgerEntry[] {
    const order = this.db.orders.find((o) => o.id === orderId);
    if (!order) throw new ApiError('Order not found');
    const items = this.db.orderItems.filter((i) => i.order_id === orderId);
    const created: CommissionLedgerEntry[] = [];
    const roles: { role: CommissionRole; profileId: string | null }[] = [
      { role: 'channel_partner', profileId: order.channel_partner_id },
      { role: 'agronomist', profileId: order.agronomist_id },
    ];
    for (const { role, profileId } of roles) {
      if (!profileId) continue;
      for (const item of items) {
        const exists = this.db.commissionLedger.some(
          (e) => e.order_item_id === item.id && e.profile_id === profileId && e.role === role,
        );
        if (exists) continue;
        const variant = this.db.variants.find((v) => v.id === item.variant_id);
        const product = this.productById(variant?.product_id);
        const rule = this.resolveCommissionRule(role, product?.id ?? null, product?.category_id ?? null);
        if (!rule) continue;
        const amount = rule.rate_type === 'percentage' ? round2((item.line_total * rule.rate_value) / 100) : round2(rule.rate_value * item.qty);
        if (amount <= 0) continue;
        const entry: CommissionLedgerEntry = {
          id: this.id('cl'),
          order_id: orderId,
          order_item_id: item.id,
          profile_id: profileId,
          role,
          amount,
          status: 'pending',
          settled_at: null,
          created_at: at,
        };
        this.db.commissionLedger.push(entry);
        created.push(entry);
        if (!silent) {
          this.notify(
            profileId,
            'Commission earned',
            `You earned ${formatCurrency(amount)} commission on ${item.product_name} (order ${order.order_no}).`,
            'commission',
            at,
          );
        }
      }
    }
    void actorId;
    return created;
  }

  /** Public idempotent wrapper (exposed through the API for parity with the SQL function). */
  calculateCommission(orderId: string): CommissionLedgerEntry[] {
    const order = this.db.orders.find((o) => o.id === orderId);
    if (!order) throw new ApiError('Order not found');
    if (!isSaleStatus(order.status)) return [];
    return this.calculateCommissionForOrder(orderId, this.nowIso(), null, true);
  }

  protected applyStatus(
    orderId: string,
    status: OrderStatus,
    actor: Profile | null,
    note?: string,
    opts: { at?: string; silent?: boolean; paymentCollected?: boolean } = {},
  ): OrderWithRelations {
    const at = opts.at ?? this.nowIso();
    const silent = opts.silent ?? false;
    const order = this.db.orders.find((o) => o.id === orderId);
    if (!order) throw new ApiError('Order not found');
    if (order.status === status) throw new ApiError(`Order is already marked as ${ORDER_STATUS_LABELS[status]}`);
    if (!canTransition(order.status, status)) {
      throw new ApiError(`Cannot move order from "${ORDER_STATUS_LABELS[order.status]}" to "${ORDER_STATUS_LABELS[status]}"`);
    }
    const items = this.db.orderItems.filter((i) => i.order_id === orderId);
    const farmer = this.db.farmers.find((f) => f.id === order.farmer_id);
    const farmerProfileId = farmer?.profile_id ?? null;
    const previous = order.status;

    order.status = status;
    order.is_on_hold = status === 'on_hold';

    const finalises = status === 'delivered' || status === 'payment_pending' || status === 'payment_confirmed';
    if (status === 'delivered' || status === 'payment_confirmed' || opts.paymentCollected === true) {
      order.payment_status = 'collected';
    }

    if (finalises) {
      for (const item of items) {
        const inv = this.invByVariant(item.variant_id);
        inv.reserved_qty = Math.max(0, inv.reserved_qty - item.qty);
        inv.updated_at = at;
        this.db.stockLedger.push({
          id: this.id('sl'),
          variant_id: item.variant_id,
          type: 'deducted',
          qty: item.qty,
          order_id: orderId,
          note: `Deducted on delivery of ${order.order_no}`,
          created_by: actor?.id ?? null,
          created_at: at,
        });
      }
      this.calculateCommissionForOrder(orderId, at, actor?.id ?? null, silent);
    }

    if (status === 'cancelled' || status === 'rejected') {
      for (const item of items) {
        const inv = this.invByVariant(item.variant_id);
        inv.available_qty += item.qty;
        inv.reserved_qty = Math.max(0, inv.reserved_qty - item.qty);
        inv.updated_at = at;
        this.db.stockLedger.push({
          id: this.id('sl'),
          variant_id: item.variant_id,
          type: 'released',
          qty: item.qty,
          order_id: orderId,
          note: `Released on ${status === 'rejected' ? 'rejection' : 'cancellation'} of ${order.order_no}`,
          created_by: actor?.id ?? null,
          created_at: at,
        });
      }
    }

    this.db.orderHistory.push({
      id: this.id('oh'),
      order_id: orderId,
      status,
      changed_by: actor?.id ?? null,
      note: note?.trim() || `Status changed from ${ORDER_STATUS_LABELS[previous]} to ${ORDER_STATUS_LABELS[status]}`,
      created_at: at,
    });

    if (!silent) {
      const payload = STATUS_NOTIFICATIONS[status]?.(order.order_no);
      if (payload && farmerProfileId) this.notify(farmerProfileId, payload.title, payload.body, status === 'delivered' ? 'delivery' : 'order_status', at);
      if (status === 'payment_pending' && order.channel_partner_id) {
        this.notify(order.channel_partner_id, 'COD payment pending', `Collect ${formatCurrency(order.total)} cash for ${order.order_no} and mark it collected.`, 'delivery', at);
      }
      if (status === 'under_review' || status === 'rejected' || status === 'on_hold') {
        if (order.channel_partner_id && order.channel_partner_id !== actor?.id) {
          this.notify(order.channel_partner_id, `Order ${ORDER_STATUS_LABELS[status]}`, `${order.order_no} is now "${ORDER_STATUS_LABELS[status]}".`, 'order_status', at);
        }
      }
      if (status === 'ready_for_delivery' && order.channel_partner_id) {
        this.notify(order.channel_partner_id, 'Order ready for delivery', `${order.order_no} is ready. Please pick it up for delivery.`, 'delivery', at);
      }
    }
    return this.toOrderWithRelations(order);
  }

  updateOrderStatus(input: UpdateOrderStatusInput): OrderWithRelations {
    const { actor } = input;
    if (actor.role === 'farmer') throw new ApiError('Farmers cannot update order status directly');
    return this.applyStatus(input.orderId, input.status, actor, input.note, { paymentCollected: input.paymentCollected });
  }

  cancelOrder(orderId: string, reason: string, actor: Profile): OrderWithRelations {
    const order = this.db.orders.find((o) => o.id === orderId);
    if (!order) throw new ApiError('Order not found');
    if (actor.role === 'farmer') {
      const farmer = this.farmerByProfile(actor.id);
      if (!farmer || farmer.id !== order.farmer_id) throw new ApiError('You can only cancel your own orders');
      if (!reason.trim()) throw new ApiError('Please provide a reason for cancellation');
    } else if (actor.role === 'channel_partner' && order.channel_partner_id !== actor.id) {
      throw new ApiError('This order is not assigned to you');
    } else if (actor.role === 'agronomist' && order.agronomist_id !== actor.id) {
      throw new ApiError('This order is not in your villages');
    }
    if (order.status === 'cancelled' || order.status === 'rejected') throw new ApiError('This order is already cancelled');
    if (order.status === 'delivered' || order.status === 'payment_confirmed') {
      throw new ApiError('Delivered orders cannot be cancelled. Please raise a query with the branch.');
    }
    const note = actor.role === 'farmer' ? `Cancellation requested by farmer: ${reason.trim()}` : `Cancelled by ${actor.full_name}: ${reason.trim()}`;
    return this.applyStatus(orderId, 'cancelled', actor, note);
  }

  /* ─────────────────────────── commissions ─────────────────────────── */

  protected toCommissionEntryView(entry: CommissionLedgerEntry): CommissionEntryView {
    const order = this.db.orders.find((o) => o.id === entry.order_id);
    const item = this.db.orderItems.find((i) => i.id === entry.order_item_id);
    const farmer = order ? this.db.farmers.find((f) => f.id === order.farmer_id) : undefined;
    return {
      ...entry,
      order_no: order?.order_no ?? '—',
      order_date: order?.created_at ?? entry.created_at,
      product_name: item?.product_name ?? '—',
      pack_size: item?.pack_size ?? '',
      qty: item?.qty ?? 0,
      line_total: item?.line_total ?? 0,
      profile_name: this.profileById(entry.profile_id)?.full_name ?? '—',
      farmer_name: this.profileById(farmer?.profile_id)?.full_name ?? '—',
    };
  }

  listCommissionEntries(params: CommissionListParams = {}): CommissionEntryView[] {
    const start = params.range ? rangeStart(params.range).getTime() : null;
    const search = lower(params.search).trim();
    return this.db.commissionLedger
      .filter((e) => (params.status ? e.status === params.status : true))
      .filter((e) => (params.role ? e.role === params.role : true))
      .filter((e) => (start === null ? true : new Date(e.created_at).getTime() >= start))
      .map((e) => this.toCommissionEntryView(e))
      .filter((e) => (search ? [e.profile_name, e.order_no, e.product_name, e.farmer_name].map(lower).join(' ').includes(search) : true))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  commissionSummaryForProfile(profileId: string, range: ReportRange = 'yearly'): CommissionSummary {
    const start = rangeStart(range).getTime();
    const entries = this.db.commissionLedger
      .filter((e) => e.profile_id === profileId && new Date(e.created_at).getTime() >= start)
      .map((e) => this.toCommissionEntryView(e))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    const sum = (status?: CommissionStatus) => round2(entries.filter((e) => !status || e.status === status).reduce((s, e) => s + e.amount, 0));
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

  setCommissionStatus(entryId: string, status: CommissionStatus): void {
    const entry = this.db.commissionLedger.find((e) => e.id === entryId);
    if (!entry) throw new ApiError('Commission entry not found');
    const allowed: Record<CommissionStatus, CommissionStatus[]> = {
      pending: ['approved', 'received'],
      approved: ['received'],
      received: [],
    };
    if (!allowed[entry.status].includes(status)) {
      throw new ApiError(`Commission cannot be moved from ${COMMISSION_STATUS_LABELS[entry.status]} to ${COMMISSION_STATUS_LABELS[status]}`);
    }
    entry.status = status;
    entry.settled_at = status === 'received' ? this.nowIso() : null;
    const order = this.db.orders.find((o) => o.id === entry.order_id);
    this.notify(
      entry.profile_id,
      status === 'approved' ? 'Commission approved' : 'Commission settled',
      status === 'approved'
        ? `Commission of ${formatCurrency(entry.amount)} for order ${order?.order_no ?? ''} has been approved.`
        : `Commission of ${formatCurrency(entry.amount)} for order ${order?.order_no ?? ''} has been marked as received.`,
      'commission',
    );
  }

  listCommissionRules(): CommissionRule[] {
    return [...this.db.commissionRules];
  }

  saveCommissionRule(input: CommissionRuleInput): CommissionRule {
    if (input.rate_value <= 0) throw new ApiError('Rate must be greater than zero');
    if (input.rate_type === 'percentage' && input.rate_value > 100) throw new ApiError('Percentage rate cannot exceed 100');
    const productId = input.product_id || null;
    const categoryId = input.category_id || null;
    if (input.role === 'channel_partner' || input.role === 'agronomist') {
      const duplicate = this.db.commissionRules.find(
        (r) =>
          r.id !== input.id &&
          r.role === input.role &&
          r.product_id === productId &&
          r.category_id === categoryId,
      );
      if (duplicate) throw new ApiError('A rule for this role and scope already exists. Edit the existing rule instead.');
    }
    const existing = input.id ? this.db.commissionRules.find((r) => r.id === input.id) : undefined;
    if (existing) {
      Object.assign(existing, {
        role: input.role,
        product_id: productId,
        category_id: categoryId,
        rate_type: input.rate_type,
        rate_value: input.rate_value,
        is_active: input.is_active ?? true,
      });
      return existing;
    }
    const rule: CommissionRule = {
      id: this.id('crl'),
      role: input.role,
      product_id: productId,
      category_id: categoryId,
      rate_type: input.rate_type,
      rate_value: input.rate_value,
      is_active: input.is_active ?? true,
    };
    this.db.commissionRules.push(rule);
    return rule;
  }

  deleteCommissionRule(ruleId: string): void {
    this.db.commissionRules = this.db.commissionRules.filter((r) => r.id !== ruleId);
  }

  /* ─────────────────────────── inventory ─────────────────────────── */

  listInventory(params: { search?: string; stockStatus?: string } = {}): InventoryRow[] {
    const search = lower(params.search).trim();
    return this.db.variants
      .map((v) => {
        const product = this.productById(v.product_id);
        const inv = this.invByVariant(v.id);
        const status = stockStatusFor(inv.available_qty, inv.low_stock_threshold);
        return {
          inventory_id: inv.id,
          variant_id: v.id,
          product_id: v.product_id,
          product_name: product?.name ?? 'Unknown product',
          category_name: this.db.categories.find((c) => c.id === product?.category_id)?.name ?? null,
          brand_name: this.db.brands.find((b) => b.id === product?.brand_id)?.name ?? null,
          image_url: product?.images[0] ?? null,
          pack_size: v.pack_size,
          price: v.price,
          available_qty: inv.available_qty,
          reserved_qty: inv.reserved_qty,
          low_stock_threshold: inv.low_stock_threshold,
          stock_status: status,
          is_active: v.is_active && (product?.is_active ?? false),
        } as InventoryRow;
      })
      .filter((r) => (params.stockStatus ? r.stock_status === params.stockStatus : true))
      .filter((r) => (search ? [r.product_name, r.pack_size, r.brand_name, r.category_name].map(lower).join(' ').includes(search) : true))
      .sort((a, b) => {
        const rank: Record<string, number> = { out_of_stock: 0, low_stock: 1, in_stock: 2 };
        return rank[a.stock_status] - rank[b.stock_status] || a.product_name.localeCompare(b.product_name);
      });
  }

  adjustStock(input: StockAdjustInput): void {
    const inv = this.invByVariant(input.variantId);
    const qty = Math.trunc(input.qty);
    if (!Number.isFinite(qty) || qty === 0) throw new ApiError('Enter a non-zero quantity');
    if (input.type === 'received' && qty < 0) throw new ApiError('Received quantity must be positive');
    if (input.type === 'damaged' && qty < 0) throw new ApiError('Damaged quantity must be positive');
    if (input.type === 'adjustment' && qty === 0) throw new ApiError('Adjustment quantity cannot be zero');
    if (!input.note.trim()) throw new ApiError('A note is required for stock adjustments');

    const delta = input.type === 'adjustment' ? qty : input.type === 'received' ? qty : -qty;
    const next = inv.available_qty + delta;
    if (next < 0) throw new ApiError(`Adjustment would make stock negative (available: ${inv.available_qty})`);
    inv.available_qty = next;
    inv.updated_at = this.nowIso();
    this.db.stockLedger.push({
      id: this.id('sl'),
      variant_id: input.variantId,
      type: input.type,
      qty,
      order_id: null,
      note: input.note.trim(),
      created_by: input.profileId,
      created_at: inv.updated_at,
    });
    const variant = this.variantById(input.variantId);
    const product = this.productById(variant.product_id);
    const status = stockStatusFor(next, inv.low_stock_threshold);
    if (status !== 'in_stock') {
      for (const adminId of this.adminIds()) {
        this.notify(
          adminId,
          status === 'out_of_stock' ? 'Out of stock alert' : 'Low stock alert',
          `${product?.name ?? 'Product'} (${variant.pack_size}) is ${status === 'out_of_stock' ? 'out of stock' : `low on stock (${next} left)`}.`,
          'stock',
        );
      }
    }
  }

  listStockLedger(params: { variantId?: string; limit?: number } = {}): StockLedgerRow[] {
    return this.db.stockLedger
      .filter((l) => (params.variantId ? l.variant_id === params.variantId : true))
      .map((l) => {
        const variant = this.db.variants.find((v) => v.id === l.variant_id);
        const product = this.productById(variant?.product_id);
        const order = l.order_id ? this.db.orders.find((o) => o.id === l.order_id) : undefined;
        return {
          ...l,
          product_name: product?.name ?? 'Unknown product',
          pack_size: variant?.pack_size ?? '',
          variant_label: `${product?.name ?? 'Product'} · ${variant?.pack_size ?? ''}`,
          created_by_name: this.profileById(l.created_by)?.full_name ?? null,
          order_no: order?.order_no ?? null,
        };
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, params.limit ?? 200);
  }
}

export { ORDER_TRANSITIONS };
