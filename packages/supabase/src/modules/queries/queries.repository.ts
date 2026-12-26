import type { Farmer, FarmerQuery, QueryRow } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../SupabaseClient';
import { applyRange, fetchAllRows, fetchInChunks, fetchProfilesByIds, fetchVillages, hasValidLimit, indexById, maybe, unwrap } from '../../SupabaseHelpers';

/**
 * Data access for farmer queries: query list, farmer lookup, creation, status
 * updates and the resolve-query RPC.
 */
export function createQueriesRepository(sb: AgriSupabaseClient) {
  return {
    /** Reads queries newest first; applies SQL pagination unless a joined-field search is requested. */
    async listQueryRows(params: { search?: string; limit?: number; offset?: number } = {}): Promise<FarmerQuery[]> {
      const ordered = sb.from('queries').select('*').order('created_at', { ascending: false });
      if (!params.search?.trim()) {
        if (hasValidLimit(params.limit)) return unwrap<FarmerQuery[]>(applyRange(ordered, params));
        return fetchAllRows<FarmerQuery>((from, to) => ordered.range(from, to));
      }
      return fetchAllRows<FarmerQuery>((from, to) => ordered.range(from, to));
    },

    /** Loads a farmer's ids needed to validate and create a query. */
    async findQueryFarmerById(farmerId: string): Promise<{ id: string; profile_id: string; village_id: string } | null> {
      return maybe<{ id: string; profile_id: string; village_id: string }>(
        sb.from('farmers').select('id, profile_id, village_id').eq('id', farmerId).maybeSingle(),
      );
    },

    /** Inserts a new query and returns the saved row. */
    async insertFarmerQueryRow(payload: {
      farmer_id: string;
      village_id: string;
      subject: string;
      description: string;
      status: 'open';
    }): Promise<FarmerQuery> {
      return unwrap<FarmerQuery>(sb.from('queries').insert(payload).select('*').single());
    },

    /** Loads only the status of one query; null when missing. */
    async findQueryStatusById(queryId: string): Promise<{ status: FarmerQuery['status'] } | null> {
      return maybe<{ status: FarmerQuery['status'] }>(sb.from('queries').select('status').eq('id', queryId).maybeSingle());
    },

    /** Updates a query's status. */
    async updateQueryStatusById(queryId: string, status: FarmerQuery['status']): Promise<void> {
      await unwrap(sb.from('queries').update({ status }).eq('id', queryId));
    },

    /** Calls the SQL RPC that marks a query resolved with a resolution note. */
    async resolveQueryViaRpc(queryId: string, note: string): Promise<void> {
      await unwrap(sb.rpc('resolve_query', { p_query_id: queryId, p_note: note }));
    },

    /** Attaches farmer, village and resolver names to raw query rows for display. */
    async enrichQueryRows(queries: FarmerQuery[]): Promise<QueryRow[]> {
      if (!queries.length) return [];
      const [villages, farmers] = await Promise.all([
        fetchVillages(sb),
        fetchInChunks(queries.map((q) => q.farmer_id), (chunk) =>
          unwrap<Pick<Farmer, 'id' | 'profile_id' | 'village_id'>[]>(
            sb.from('farmers').select('id, profile_id, village_id').in('id', chunk),
          ),
        ),
      ]);
      const profiles = await fetchProfilesByIds(sb, [
        ...farmers.map((f) => f.profile_id),
        ...queries.map((q) => q.resolved_by),
      ]);
      const profileMap = indexById(profiles);
      const villageMap = indexById(villages);
      const farmerMap = indexById(farmers);
      return queries.map((q) => {
        const farmer = farmerMap.get(q.farmer_id);
        const fp = farmer ? profileMap.get(farmer.profile_id) : undefined;
        return {
          ...q,
          farmer_name: fp?.full_name ?? 'Unknown farmer',
          farmer_phone: fp?.phone ?? '',
          village_name: q.village_id ? villageMap.get(q.village_id)?.name ?? null : null,
          resolved_by_name: q.resolved_by ? profileMap.get(q.resolved_by)?.full_name ?? null : null,
          resolved_by_role: q.resolved_by ? profileMap.get(q.resolved_by)?.role ?? null : null,
        };
      });
    },
  };
}

export type QueriesRepository = ReturnType<typeof createQueriesRepository>;
