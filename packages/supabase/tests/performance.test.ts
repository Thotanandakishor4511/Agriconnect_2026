import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ROLE_LABELS,
  type ReportResult,
} from '@agriconnect/shared';
import {
  applyRange,
  fetchAllRows,
  fetchInChunks,
  fetchProfiles,
  fetchProfilesByIds,
  fetchVillages,
  hasValidLimit,
  invalidateReferenceCache,
  paginateRows,
} from '../src/SupabaseHelpers.ts';
import { createQueriesRepository } from '../src/modules/queries/queries.repository.ts';
import { createQueriesService } from '../src/modules/queries/queries.service.ts';
import { createReportsService } from '../src/modules/reports/reports.service.ts';

type Row = Record<string, unknown>;
type TableData = Record<string, Row[]>;

type QueryCall = {
  table: string;
  range?: [number, number];
  limit?: number;
  inFilter?: { column: string; values: unknown[] };
  searchSkippedRange?: boolean;
};

/**
 * Minimal in-memory Supabase query builder that supports the chain methods
 * used by repositories and services in these tests.
 */
function createFakeClient(tables: TableData) {
  const calls: QueryCall[] = [];
  const client = {
    from(table: string) {
      const call: QueryCall = { table };
      calls.push(call);
      let rows = (tables[table] ?? []).map((row) => ({ ...row }));

      const chain = {
        /** Selects columns; tests keep full rows so this is a no-op. */
        select() {
          return chain;
        },
        /** Orders rows in memory (single-column string/number ordering). */
        order(column: string, options?: { ascending?: boolean }) {
          const asc = options?.ascending !== false;
          rows = rows.slice().sort((a, b) => {
            const av = a[column] as string | number;
            const bv = b[column] as string | number;
            if (av === bv) return 0;
            return (av < bv ? -1 : 1) * (asc ? 1 : -1);
          });
          return chain;
        },
        /** Filters rows by equality. */
        eq(column: string, value: unknown) {
          rows = rows.filter((row) => row[column] === value);
          return chain;
        },
        /** Filters rows to a set of column values. */
        in(column: string, values: unknown[]) {
          call.inFilter = { column, values: [...values] };
          rows = rows.filter((row) => values.includes(row[column]));
          return chain;
        },
        /** Filters rows that do not equal a value. */
        neq(column: string, value: unknown) {
          rows = rows.filter((row) => row[column] !== value);
          return chain;
        },
        /** Filters rows greater than or equal to a value. */
        gte(column: string, value: unknown) {
          rows = rows.filter((row) => (row[column] as string | number) >= (value as string | number));
          return chain;
        },
        /** Filters rows less than or equal to a value. */
        lte(column: string, value: unknown) {
          rows = rows.filter((row) => (row[column] as string | number) <= (value as string | number));
          return chain;
        },
        /** Applies 0-based inclusive range pagination to the fake rows. */
        range(from: number, to: number) {
          call.range = [from, to];
          rows = rows.slice(from, to + 1);
          return chain;
        },
        /** Applies a row limit to the fake rows. */
        limit(count: number) {
          call.limit = count;
          rows = rows.slice(0, count);
          return chain;
        },
        /** Makes the chain awaitable like a Supabase filter builder. */
        then(onFulfilled: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) {
          return Promise.resolve({ data: rows, error: null }).then(onFulfilled, onRejected);
        },
      };
      return chain;
    },
  };
  return { client: client as never, calls };
}

test('applyRange and paginateRows apply valid offset/limit values consistently', () => {
  const calls: [number, number][] = [];
  const query = {
    /** Records range requests instead of running SQL. */
    range(from: number, to: number) {
      calls.push([from, to]);
      return query;
    },
  };

  assert.equal(applyRange(query, {}), query);
  assert.equal(applyRange(query, { limit: 0 }), query);
  assert.equal(applyRange(query, { limit: -2 }), query);
  assert.deepEqual(calls, []);

  assert.equal(applyRange(query, { limit: 2.9, offset: 3.7 }), query);
  assert.deepEqual(calls, [[3, 4]]);
  assert.equal(hasValidLimit(0), false);
  assert.equal(hasValidLimit(1), true);

  const rows = ['a', 'b', 'c', 'd'];
  assert.deepEqual(paginateRows(rows, {}), rows);
  assert.deepEqual(paginateRows(rows, { offset: 1 }), ['b', 'c', 'd']);
  assert.deepEqual(paginateRows(rows, { offset: 1, limit: 2 }), ['b', 'c']);
  assert.deepEqual(paginateRows(rows, { offset: 1, limit: -1 }), ['b', 'c', 'd']);
});

test('reference reads cache profiles/villages per client and invalidate on demand', async () => {
  const { client, calls } = createFakeClient({
    profiles: [{ id: 'p1', full_name: 'Asha' }],
    villages: [{ id: 'v1', name: 'Rampur' }],
  });
  const profileCalls = () => calls.filter((c) => c.table === 'profiles').length;
  const villageCalls = () => calls.filter((c) => c.table === 'villages').length;

  const [first, second] = await Promise.all([fetchProfiles(client), fetchProfiles(client)]);
  assert.equal(first, second);
  assert.equal(profileCalls(), 1);

  await fetchVillages(client);
  await fetchVillages(client);
  assert.equal(villageCalls(), 1);

  invalidateReferenceCache(client, 'profiles');
  await fetchProfiles(client);
  assert.equal(profileCalls(), 2);
  await fetchVillages(client);
  assert.equal(villageCalls(), 1);

  invalidateReferenceCache(client);
  await fetchVillages(client);
  assert.equal(villageCalls(), 2);
});

test('queries repository pushes pagination to SQL only without a text search', async () => {
  const { client, calls } = createFakeClient({
    queries: [
      { id: 'q1' },
      { id: 'q2' },
      { id: 'q3' },
    ],
  });
  const repo = createQueriesRepository(client);

  const page = await repo.listQueryRows({ limit: 2, offset: 1 });
  assert.deepEqual(page.map((q) => q.id), ['q2', 'q3']);
  assert.deepEqual(calls[0].range, [1, 2]);

  await repo.listQueryRows({ search: 'alpha', limit: 2, offset: 1 });
  assert.deepEqual(calls[1].range, [0, 999]);
});

test('queries service paginates both SQL-paginated and joined-search results', async () => {
  const { client, calls } = createFakeClient({
    profiles: [
      { id: 'p1', full_name: 'Asha', phone: '111', role: 'farmer', is_active: true },
      { id: 'p2', full_name: 'Bala', phone: '222', role: 'farmer', is_active: true },
      { id: 'p3', full_name: 'Chitra', phone: '333', role: 'agronomist', is_active: true },
    ],
    villages: [{ id: 'v1', name: 'Rampur' }],
    farmers: [
      { id: 'f1', profile_id: 'p1', village_id: 'v1' },
      { id: 'f2', profile_id: 'p2', village_id: 'v1' },
    ],
    queries: [
      { id: 'q1', farmer_id: 'f1', village_id: 'v1', subject: 'Alpha pest', description: 'Leaf spots', resolved_by: null },
      { id: 'q2', farmer_id: 'f2', village_id: 'v1', subject: 'Beta wilt', description: 'Wilting', resolved_by: 'p3' },
      { id: 'q3', farmer_id: 'f1', village_id: 'v1', subject: 'Alpha disease', description: 'Yellowing', resolved_by: null },
    ],
  });
  const admin = { id: 'admin', role: 'admin' } as never;
  const service = createQueriesService(client);

  const page = await service.listFarmerQueries({ profile: admin, limit: 2, offset: 1 });
  assert.deepEqual(page.map((q) => q.id), ['q2', 'q3']);
  assert.equal(page[1].farmer_name, 'Asha');

  const filtered = await service.listFarmerQueries({ profile: admin, search: 'alpha', limit: 1, offset: 1 });
  assert.deepEqual(filtered.map((q) => q.id), ['q3']);

  const offsetOnly = await service.listFarmerQueries({ profile: admin, limit: -1, offset: 1 });
  assert.deepEqual(offsetOnly.map((q) => q.id), ['q2', 'q3']);

  const lastSearchCall = calls.filter((c) => c.table === 'queries').at(-1);
  assert.deepEqual(lastSearchCall?.range, [0, 999]);
});

test('reports service maps view-backed order, inventory and field activity rows', async () => {
  const { client, calls } = createFakeClient({
    order_summary: [
      {
        order_no: 'ORD-1',
        created_at: '2099-01-02T10:00:00Z',
        farmer_name: 'Asha',
        village_name: 'Rampur',
        source: 'farmer',
        status: 'delivered',
        payment_status: 'collected',
        total_qty: 3,
        total: 450,
      },
    ],
    inventory_status: [
      {
        product_name: 'Urea',
        pack_size: '50kg',
        category_name: 'Fertilizer',
        available_qty: 4,
        reserved_qty: 1,
        low_stock_threshold: 5,
        stock_status: 'low_stock',
        price: 100,
      },
    ],
    visit_summary: [
      {
        visit_date: '2099-01-03',
        full_name: 'Chitra',
        role: 'agronomist',
        village_name: 'Rampur',
        farmers_contacted: 7,
        new_registrations: 2,
        orders_generated: 1,
        issues: '',
      },
    ],
  });
  const service = createReportsService(client, {
    farmers: { enrichFarmerRows: async (rows: unknown[]) => rows } as never,
    commissions: { enrichCommissionLedgerEntries: async (rows: unknown[]) => rows } as never,
  });

  const orders = await service.getReportResultById('orders', 'yearly');
  assert.deepEqual(orders.rows, [
    {
      order_no: 'ORD-1',
      date: orders.rows[0].date,
      farmer: 'Asha',
      village: 'Rampur',
      source: 'Farmer',
      status: 'Delivered',
      payment: 'Collected',
      items: 3,
      total: 450,
    },
  ]);

  const inventory = await service.getReportResultById('inventory', 'yearly');
  assert.deepEqual(inventory.rows, [
    {
      product: 'Urea',
      pack: '50kg',
      category: 'Fertilizer',
      available: 4,
      reserved: 1,
      threshold: 5,
      status: 'Low Stock',
      price: 100,
      stock_value: 400,
    },
  ]);

  const visits: ReportResult = await service.getReportResultById('field_activity', 'yearly');
  assert.equal(visits.rows.length, 1);
  assert.equal(visits.rows[0].staff, 'Chitra');
  assert.equal(visits.rows[0].role, ROLE_LABELS.agronomist);
  assert.equal(visits.rows[0].village, 'Rampur');
  assert.equal(visits.rows[0].issues, 'None');
  assert.ok(calls.some((c) => c.table === 'visit_summary'));
});

test('fetchInChunks splits large ID lists into <=100-item chunks and skips empty lists', async () => {
  const { client, calls } = createFakeClient({
    order_items: Array.from({ length: 235 }, (_, i) => ({
      id: `item-${i}`,
      order_id: `ord-${i}`,
    })),
  });

  const empty = await fetchInChunks([], async () => []);
  assert.deepEqual(empty, []);
  assert.equal(calls.length, 0);

  const ids = Array.from({ length: 235 }, (_, i) => `ord-${i}`);
  const rows = await fetchInChunks(ids, async (chunk) => {
    const res = await client.from('order_items').select('*').in('order_id', chunk);
    return res.data ?? [];
  });

  assert.equal(rows.length, 235);
  assert.equal(calls.length, 3);
  assert.equal(calls[0].inFilter?.values.length, 100);
  assert.equal(calls[1].inFilter?.values.length, 100);
  assert.equal(calls[2].inFilter?.values.length, 35);
});

test('fetchAllRows pages past the 1,000-row PostgREST cap automatically', async () => {
  const { client, calls } = createFakeClient({
    orders: Array.from({ length: 1250 }, (_, i) => ({ id: `ord-${i}` })),
  });

  const rows = await fetchAllRows((from, to) =>
    client.from('orders').select('*').range(from, to),
  );

  assert.equal(rows.length, 1250);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].range, [0, 999]);
  assert.deepEqual(calls[1].range, [1000, 1999]);
});

test('fetchProfilesByIds fetches only referenced profile IDs in deduplicated chunks', async () => {
  const { client, calls } = createFakeClient({
    profiles: [
      { id: 'p1', full_name: 'Asha', phone: '111', role: 'farmer', is_active: true },
      { id: 'p2', full_name: 'Bala', phone: '222', role: 'farmer', is_active: true },
      { id: 'p3', full_name: 'Chitra', phone: '333', role: 'agronomist', is_active: true },
    ],
  });

  const rows = await fetchProfilesByIds(client, ['p1', 'p3', 'p1', null, undefined]);
  assert.deepEqual(rows.map((p) => p.id).sort(), ['p1', 'p3']);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].inFilter?.values, ['p1', 'p3']);
});
