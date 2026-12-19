import { daysBetween, type OrderStatus, type SeedOrder } from '@agriconnect/shared';
import { DemoAdmin } from './demo-admin';
import { STATUS_PATHS } from './demo-orders';

const STATE_VERSION = 1;

/**
 * Complete demo backend. Seeds master data, then replays seed orders through
 * the same placeOrder/applyStatus logic used at runtime so stock, ledger,
 * history and commission entries are always consistent.
 */
export class DemoStore extends DemoAdmin {
  private seedOrders: SeedOrder[] = [];

  init(): void {
    this.sessionProfileId = null;
    const seed = this.seedBase();
    this.seedOrders = seed.seedOrders;
    this.seq = 5000;
    this.seedCounter = 0;
    this.seedInitialData();
    this.emitAuth();
  }

  private seedInitialData(): void {
    // Opening stock ledger so the ledger view has a full audit trail.
    const opening = new Date();
    opening.setDate(opening.getDate() - 30);
    const openingAt = opening.toISOString();
    for (const inv of this.db.inventory) {
      if (inv.available_qty > 0) {
        this.db.stockLedger.push({
          id: this.id('sl'),
          variant_id: inv.variant_id,
          type: 'received',
          qty: inv.available_qty,
          order_id: null,
          note: 'Opening stock',
          created_by: 'u-admin',
          created_at: openingAt,
        });
      }
    }

    const now = Date.now();
    for (const seedOrder of this.seedOrders) {
      const created = new Date();
      created.setDate(created.getDate() - seedOrder.daysAgo);
      created.setHours(9 + (this.seedCounter % 8), 10 + (this.seedCounter % 45), 0, 0);
      this.seedCounter += 1;
      const createdAt = created.toISOString();
      const order = this.placeOrder(
        {
          farmerId: seedOrder.farmerId,
          source: seedOrder.source,
          placedByProfileId: seedOrder.placedByProfileId,
          items: seedOrder.items,
          note: seedOrder.note,
        },
        { at: createdAt, silent: true },
      );
      this.driveToStatus(order.id, seedOrder, created.getTime(), now);
    }

    // Older commissions have already been processed by the branch.
    for (const entry of this.db.commissionLedger) {
      const age = daysBetween(entry.created_at);
      if (age >= 22) {
        entry.status = 'received';
        entry.settled_at = new Date(new Date(entry.created_at).getTime() + 7 * 86400000).toISOString();
      } else if (age >= 8) {
        entry.status = 'approved';
      }
    }
    this.db.notifications.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  private driveToStatus(orderId: string, seedOrder: SeedOrder, createdMs: number, nowMs: number): void {
    const path: OrderStatus[] = STATUS_PATHS[seedOrder.finalStatus];
    const n = path.length;
    path.forEach((status, idx) => {
      const atTs = createdMs + ((nowMs - createdMs) * (idx + 1)) / (n + 2);
      const at = new Date(Math.min(atTs, nowMs)).toISOString();
      const actor = idx === 0 ? this.profileById(seedOrder.placedByProfileId) ?? null : this.profileById('u-admin') ?? null;
      this.applyStatus(orderId, status, actor, undefined, { at, silent: true });
    });
  }

  /* ─────────────── state export / import for web persistence ─────────────── */

  exportState(): string {
    return JSON.stringify({
      v: STATE_VERSION,
      seq: this.seq,
      db: this.db,
      credentials: Array.from(this.credentials.entries()),
      sessionProfileId: this.sessionProfileId,
    });
  }

  importState(raw: string): boolean {
    try {
      const parsed = JSON.parse(raw) as {
        v?: number;
        seq?: number;
        db?: { profiles?: unknown[] };
        credentials?: [string, string][];
        sessionProfileId?: string | null;
      };
      if (parsed.v !== STATE_VERSION || !parsed.db || !Array.isArray(parsed.db.profiles) || parsed.db.profiles.length === 0) return false;
      this.db = parsed.db as typeof this.db;
      this.seq = parsed.seq ?? 5000;
      this.credentials = new Map(parsed.credentials ?? []);
      // Only restore a session that still points at an active profile.
      const restored = parsed.sessionProfileId ? this.db.profiles.find((p) => p.id === parsed.sessionProfileId && p.is_active) : undefined;
      this.sessionProfileId = restored?.id ?? null;
      return true;
    } catch {
      return false;
    }
  }
}
