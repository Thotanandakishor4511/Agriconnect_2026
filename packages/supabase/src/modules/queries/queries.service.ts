import type { AgriSupabaseClient } from '../../SupabaseClient';
import { hasValidLimit, lower, paginateRows } from '../../SupabaseHelpers';
import type { QueriesContract, QueryListParams } from './queries.contract';
import { createQueriesRepository } from './queries.repository';

/** Public queries contract (`AgriApi['queries']`). */
export type QueriesService = QueriesContract;

/**
 * Business operations for farmer queries: listing/searching, raising a query,
 * starting work and resolving with a note.
 */
export function createQueriesService(sb: AgriSupabaseClient): QueriesService {
  const repo = createQueriesRepository(sb);

  return {
    /** Lists enriched queries, optionally filtered by a text search and paginated. */
    async listFarmerQueries(params: QueryListParams) {
      const search = lower(params.search).trim();
      const rows = await repo.listQueryRows(params);
      const enriched = await repo.enrichQueryRows(rows);
      if (!search) return hasValidLimit(params.limit) ? enriched : paginateRows(enriched, params);
      const filtered = enriched.filter((q) =>
        [q.subject, q.description, q.farmer_name, q.village_name].map(lower).join(' ').includes(search),
      );
      return paginateRows(filtered, params);
    },

    /** Validates and creates a query for a farmer; farmers may only raise their own. */
    async createFarmerQuery(input) {
      const farmer = await repo.findQueryFarmerById(input.farmerId);
      if (!farmer) throw new Error('Farmer not found');
      if (input.profile.role === 'farmer' && farmer.profile_id !== input.profile.id) {
        throw new Error('You can only raise queries for your own account');
      }
      if (!input.subject.trim() || input.description.trim().length < 10) {
        throw new Error('Please add a subject and describe your problem in at least 10 characters');
      }
      const row = await repo.insertFarmerQueryRow({
        farmer_id: farmer.id,
        village_id: farmer.village_id,
        subject: input.subject.trim(),
        description: input.description.trim(),
        status: 'open',
      });
      const [enriched] = await repo.enrichQueryRows([row]);
      return (
        enriched ?? {
          ...row,
          farmer_name: input.profile.full_name,
          farmer_phone: input.profile.phone,
          village_name: null,
          resolved_by_name: null,
          resolved_by_role: null,
        }
      );
    },

    /** Moves an open query to in-progress (staff only; no-op when already in progress). */
    async markQueryInProgressById(queryId, profile) {
      if (profile.role === 'farmer') throw new Error('Farmers cannot update query status');
      const row = await repo.findQueryStatusById(queryId);
      if (!row) throw new Error('Query not found');
      if (row.status === 'resolved') throw new Error('This query is already resolved');
      if (row.status === 'in_progress') return;
      await repo.updateQueryStatusById(queryId, 'in_progress');
    },

    /** Resolves a query with a note through the SQL RPC (staff only). */
    async resolveQueryById(queryId, note, profile) {
      if (profile.role === 'farmer') throw new Error('Farmers cannot update query status');
      await repo.resolveQueryViaRpc(queryId, note);
    },
  };
}
