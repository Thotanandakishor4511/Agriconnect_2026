import type {
  CommissionEntryView,
  CommissionRole,
  CommissionRule,
  CommissionStatus,
  CommissionSummary,
  ReportRange,
} from '@agriconnect/shared';

/** Input for creating/updating a commission rule. */
export interface CommissionRuleInput {
  id?: string;
  role: CommissionRole;
  product_id?: string | null;
  category_id?: string | null;
  rate_type: CommissionRule['rate_type'];
  rate_value: number;
  is_active?: boolean;
}

/** Filters accepted when listing commission entries. */
export interface CommissionListParams {
  status?: CommissionStatus;
  role?: CommissionRole;
  range?: ReportRange;
  search?: string;
  /** Maximum rows to return. */
  limit?: number;
  /** Zero-based row offset for pagination. */
  offset?: number;
}

/** Commission methods exposed as `AgriApi['commissions']`. */
export interface CommissionsContract {
  getCommissionSummaryByProfileId(profileId: string, range?: ReportRange): Promise<CommissionSummary>;
  listCommissionEntries(params?: CommissionListParams): Promise<CommissionEntryView[]>;
  updateCommissionEntryStatusById(entryId: string, status: CommissionStatus): Promise<void>;
  listCommissionRules(): Promise<CommissionRule[]>;
  saveCommissionRule(input: CommissionRuleInput): Promise<CommissionRule>;
  deleteCommissionRuleById(ruleId: string): Promise<void>;
}
