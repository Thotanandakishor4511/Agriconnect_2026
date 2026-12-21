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
  list(params: QueryListParams): Promise<QueryRow[]>;
  create(input: { farmerId: string; subject: string; description: string; profile: Profile }): Promise<QueryRow>;
  start(queryId: string, profile: Profile): Promise<void>;
  resolve(queryId: string, note: string, profile: Profile): Promise<void>;
}
