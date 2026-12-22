import {
  type InventoryRow,
  type Order,
  type StockLedgerRow,
  type StockStatus,
} from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../supabase-client';
import { applyRange, fetchProfiles, hasValidLimit, indexById, maybe, unwrap } from '../../supabase-helpers';

/** Ledger entry types that a manual stock adjustment can write. */
export type StockAdjustType = 'received' | 'damaged' | 'adjustment';

/** Ledger row shape returned by the table before enrichment. */
type RawStockLedgerRow = Omit<
  StockLedgerRow,
  'product_name' | 'pack_size' | 'variant_label' | 'created_by_name' | 'order_no'
>;

/**
 * Data access for inventory: stock rows, quantity updates and the stock ledger.
 */
export function createInventoryRepository(sb: AgriSupabaseClient) {
  return {
    /**
     * Reads inventory rows from the `inventory_status` SQL view (product/category/
     * brand joins and stock status are computed in Postgres). Optional status
     * filtering is pushed to SQL; text search/sort/pagination stay in the service.
     */
    async listInventoryStatusRows(params: { stockStatus?: StockStatus } = {}): Promise<InventoryRow[]> {
      let q = sb
        .from('inventory_status')
        .select(
          'inventory_id, variant_id, product_id, product_name, category_name, brand_name, image_url, pack_size, price, available_qty, reserved_qty, low_stock_threshold, stock_status, is_active',
        );
      if (params.stockStatus) q = q.eq('stock_status', params.stockStatus);
      return unwrap<InventoryRow[]>(q.order('product_name'));
    },

    /** Loads one inventory row for a variant (id + current available quantity). */
    async findInventoryByVariantId(variantId: string): Promise<{ id: string; available_qty: number } | null> {
      return maybe<{ id: string; available_qty: number }>(
        sb.from('inventory').select('id, available_qty').eq('variant_id', variantId).maybeSingle(),
      );
    },

    /** Sets the available quantity of one inventory row and stamps `updated_at`. */
    async updateInventoryAvailableQuantityById(inventoryId: string, availableQty: number): Promise<void> {
      await unwrap(
        sb.from('inventory')
          .update({ available_qty: availableQty, updated_at: new Date().toISOString() })
          .eq('id', inventoryId),
      );
    },

    /** Inserts a manual stock ledger entry (no order attached). */
    async insertStockLedgerEntry(entry: {
      variant_id: string;
      type: StockAdjustType;
      qty: number;
      note: string;
      created_by: string;
    }): Promise<void> {
      await unwrap(
        sb.from('stock_ledger').insert({
          variant_id: entry.variant_id,
          type: entry.type,
          qty: entry.qty,
          order_id: null,
          note: entry.note,
          created_by: entry.created_by,
        }),
      );
    },

    /** Reads stock ledger rows (optionally one variant) newest first with display labels attached. */
    async listStockLedgerRows(params: { variantId?: string; limit?: number; offset?: number }): Promise<StockLedgerRow[]> {
      let q = sb.from('stock_ledger').select('*');
      if (params.variantId) q = q.eq('variant_id', params.variantId);
      const rows = await unwrap<RawStockLedgerRow[]>(
        applyRange(q.order('created_at', { ascending: false }), {
          limit: hasValidLimit(params.limit) ? params.limit : 200,
          offset: params.offset,
        }),
      );
      if (!rows.length) return [];
      const [profiles, variants, orders] = await Promise.all([
        fetchProfiles(sb),
        unwrap<{ id: string; product_id: string; pack_size: string }[]>(
          sb
            .from('product_variants')
            .select('id, product_id, pack_size')
            .in('id', Array.from(new Set(rows.map((r) => r.variant_id)))),
        ),
        rows.some((r) => r.order_id)
          ? unwrap<Pick<Order, 'id' | 'order_no'>[]>(
              sb
                .from('orders')
                .select('id, order_no')
                .in('id', Array.from(new Set(rows.map((r) => r.order_id).filter((x): x is string => !!x)))),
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
    },
  };
}

export type InventoryRepository = ReturnType<typeof createInventoryRepository>;
