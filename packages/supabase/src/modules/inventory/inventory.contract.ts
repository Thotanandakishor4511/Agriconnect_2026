import type { InventoryRow, StockLedgerRow, StockStatus } from '@agriconnect/shared';

/** Input for a manual stock adjustment. */
export interface StockAdjustInput {
  variantId: string;
  type: 'received' | 'damaged' | 'adjustment';
  qty: number;
  note: string;
  profileId: string;
}

/** Inventory methods exposed as `AgriApi['inventory']`. */
export interface InventoryContract {
  listInventoryStock(params?: {
    search?: string;
    stockStatus?: StockStatus;
    /** Maximum rows to return. */
    limit?: number;
    /** Zero-based row offset for pagination. */
    offset?: number;
  }): Promise<InventoryRow[]>;
  adjustInventoryStock(input: StockAdjustInput): Promise<void>;
  listStockLedgerEntries(params?: { variantId?: string; limit?: number; offset?: number }): Promise<StockLedgerRow[]>;
}
