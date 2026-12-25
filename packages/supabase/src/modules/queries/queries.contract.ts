import type { Profile, QueryRow } from '@agriconnect/shared';

/** Filters accepted when listing queries. */
export interface QueryListParams {
  profile: Profile;
  search?: string;
  /** Maximum rows to return. */
  limit?: number;
  /** Zero-based row offset for pagination. */
  offset?: number;
}

/** Query methods exposed as `AgriApi['queries']`. */
export interface QueriesContract {
  listFarmerQueries(params: QueryListParams): Promise<QueryRow[]>;
  createFarmerQuery(input: { farmerId: string; subject: string; description: string; profile: Profile }): Promise<QueryRow>;
  markQueryInProgressById(queryId: string, profile: Profile): Promise<void>;
  resolveQueryById(queryId: string, note: string, profile: Profile): Promise<void>;
}
