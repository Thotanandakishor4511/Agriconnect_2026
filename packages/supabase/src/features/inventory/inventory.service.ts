import type { InventoryRow, StockLedgerRow } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../supabase-client';
import { lower, paginateRows } from '../../supabase-helpers';
import type { InventoryContract } from './inventory.contract';
import { createInventoryRepository } from './inventory.repository';

/** Public inventory contract (`AgriApi['inventory']`). */
export type InventoryService = InventoryContract;

/** Sorts inventory rows by urgency (out of stock, low stock, in stock) then product name. */
function inventoryRowSort(rows: InventoryRow[]): InventoryRow[] {
  const rank: Record<string, number> = { out_of_stock: 0, low_stock: 1, in_stock: 2 };
  return rows.sort((a, b) => rank[a.stock_status] - rank[b.stock_status] || a.product_name.localeCompare(b.product_name));
}

/**
 * Business operations for inventory: filtered stock list, validated manual
 * stock adjustments and ledger history.
 */
export function createInventoryService(sb: AgriSupabaseClient): InventoryService {
  const repo = createInventoryRepository(sb);

  return {
    /** Lists inventory sorted by stock urgency, filtered by status and text search, then paginated. */
    async list(params: { search?: string; stockStatus?: InventoryRow['stock_status']; limit?: number; offset?: number } = {}) {
      const search = lower(params.search).trim();
      const rows = inventoryRowSort(await repo.listRows({ stockStatus: params.stockStatus })).filter((r) =>
        search ? [r.product_name, r.pack_size, r.brand_name, r.category_name].map(lower).join(' ').includes(search) : true,
      );
      return paginateRows(rows, params);
    },

    /** Validates a stock adjustment, updates available stock and writes a ledger entry. */
    async adjust(input) {
      const inv = await repo.findInventoryByVariant(input.variantId);
      if (!inv) throw new Error('Inventory record not found for this pack');
      const qty = Math.trunc(input.qty);
      if (!Number.isFinite(qty) || qty === 0) throw new Error('Enter a non-zero quantity');
      if (input.type === 'received' && qty < 0) throw new Error('Received quantity must be positive');
      if (input.type === 'damaged' && qty < 0) throw new Error('Damaged quantity must be positive');
      if (!input.note.trim()) throw new Error('A note is required for stock adjustments');
      const delta = input.type === 'adjustment' ? qty : input.type === 'received' ? Math.abs(qty) : -Math.abs(qty);
      const next = inv.available_qty + delta;
      if (next < 0) throw new Error(`Adjustment would make stock negative (available: ${inv.available_qty})`);
      await repo.updateAvailableQty(inv.id, next);
      await repo.insertLedgerEntry({
        variant_id: input.variantId,
        type: input.type,
        qty: Math.abs(qty),
        note: input.note.trim(),
        created_by: input.profileId,
      });
    },

    /** Lists enriched stock ledger history (optionally one variant, default limit 200). */
    async ledger(params = {}): Promise<StockLedgerRow[]> {
      return repo.listLedgerRows(params);
    },
  };
}
