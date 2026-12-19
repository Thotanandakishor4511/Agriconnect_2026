import { useEffect, useState } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
  type UseQueryOptions,
} from '@tanstack/react-query';
import type {
  CommissionStatus,
  FarmerDetail,
  FarmerListItem,
  ProductFilters,
  Profile,
  QueryRow,
  ReportId,
  ReportRange,
  Role,
  StockStatus,
} from '@agriconnect/shared';
import {
  getApi,
  type AttendanceListParams,
  type CommissionListParams,
  type FarmerListParams,
  type OrderListParams,
  type VisitReportParams,
  type VisitScheduleParams,
} from '@agriconnect/supabase';

function useAuthedQuery<T>(key: QueryKey, fn: () => Promise<T>, options?: Omit<UseQueryOptions<T, Error, T, QueryKey>, 'queryKey' | 'queryFn'>) {
  return useQuery<T, Error, T, QueryKey>({ queryKey: key, queryFn: fn, ...options });
}

/* ─────────────────────────── Read hooks ─────────────────────────── */

export const useFarmerDashboard = (profileId: string | undefined) =>
  useAuthedQuery(['farmer-dashboard', profileId], () => getApi().dashboard.farmer(profileId as string), { enabled: !!profileId });

export const useCpDashboard = (profileId: string | undefined) =>
  useAuthedQuery(['cp-dashboard', profileId], () => getApi().dashboard.cp(profileId as string), { enabled: !!profileId });

export const useAgronomistDashboard = (profileId: string | undefined) =>
  useAuthedQuery(['agronomist-dashboard', profileId], () => getApi().dashboard.agronomist(profileId as string), { enabled: !!profileId });

export const useProducts = (filters: ProductFilters = {}, enabled = true) =>
  useAuthedQuery(['products', filters], () => getApi().catalog.listProducts(filters), { enabled });

export const useProduct = (id: string | undefined) =>
  useAuthedQuery(['product', id], () => getApi().catalog.getProduct(id as string), { enabled: !!id });

export const useCategories = () => useAuthedQuery(['categories'], () => getApi().catalog.listCategories());
export const useBrands = () => useAuthedQuery(['brands'], () => getApi().catalog.listBrands());
export const useCrops = () => useAuthedQuery(['crops'], () => getApi().catalog.listCrops());
export const useCropCalendars = () => useAuthedQuery(['crop-calendars'], () => getApi().catalog.getCropCalendars());
export const useVillages = () => useAuthedQuery(['villages'], () => getApi().locations.listVillages());

export const useOrders = (params: OrderListParams = {}, enabled = true) =>
  useAuthedQuery(['orders', params], () => getApi().orders.list(params), { enabled });

export const useOrder = (id: string | undefined) =>
  useAuthedQuery(['order', id], () => getApi().orders.get(id as string), { enabled: !!id });

export const useFarmers = (params: FarmerListParams = {}, enabled = true) =>
  useAuthedQuery(['farmers', params], () => getApi().farmers.list(params), { enabled });

export const useFarmer = (farmerId: string | undefined) =>
  useAuthedQuery<FarmerDetail | null>(['farmer', farmerId], () => getApi().farmers.getById(farmerId as string), { enabled: !!farmerId });

export const useFarmerByProfile = (profileId: string | undefined) =>
  useAuthedQuery(['farmer-by-profile', profileId], () => getApi().farmers.getByProfile(profileId as string), { enabled: !!profileId });

export const useNotifications = (profileId: string | undefined) =>
  useAuthedQuery(['notifications', profileId], () => getApi().notifications.list(profileId as string), { enabled: !!profileId });

export const useQueriesList = (profile: Profile | undefined, search?: string) =>
  useAuthedQuery<QueryRow[]>(['queries', profile?.id, profile?.role, search ?? ''], () => getApi().queries.list({ profile: profile as Profile, search }), {
    enabled: !!profile,
  });

export const useConsultationsList = (profile: Profile | undefined) =>
  useAuthedQuery(['consultations', profile?.id], () => getApi().consultations.list(profile as Profile), { enabled: !!profile });

export const useCommissionSummary = (profileId: string | undefined, range: ReportRange = 'yearly') =>
  useAuthedQuery(['commission-summary', profileId, range], () => getApi().commissions.summaryForProfile(profileId as string, range), {
    enabled: !!profileId,
  });

export const useCommissionRules = () => useAuthedQuery(['commission-rules'], () => getApi().commissions.listRules());

export const useCommissionEntries = (params: CommissionListParams = {}, enabled = true) =>
  useAuthedQuery(['commission-entries', params], () => getApi().commissions.listAll(params), { enabled });

export const useTodayAttendance = (profileId: string | undefined) =>
  useAuthedQuery(['attendance-today', profileId], () => getApi().attendance.getToday(profileId as string), { enabled: !!profileId });

export const useAttendanceList = (params: AttendanceListParams = {}, enabled = true) =>
  useAuthedQuery(['attendance', params], () => getApi().attendance.list(params), { enabled });

export const useVisitSchedules = (params: VisitScheduleParams = {}, enabled = true) =>
  useAuthedQuery(['visit-schedules', params], () => getApi().visits.listSchedules(params), { enabled });

export const useVisitReports = (params: VisitReportParams = {}, enabled = true) =>
  useAuthedQuery(['visit-reports', params], () => getApi().visits.listReports(params), { enabled });

export const useInventory = (params: { search?: string; stockStatus?: StockStatus } = {}, enabled = true) =>
  useAuthedQuery(['inventory', params], () => getApi().inventory.list(params), { enabled });

export const useStockLedger = (params: { variantId?: string; limit?: number } = {}, enabled = true) =>
  useAuthedQuery(['stock-ledger', params], () => getApi().inventory.ledger(params), { enabled });

export const useReport = (reportId: ReportId, range: ReportRange) =>
  useAuthedQuery(['report', reportId, range], () => getApi().reports.get(reportId, range));

export const useUsers = (role?: Role) => useAuthedQuery(['users', role ?? 'all'], () => getApi().admin.listUsers(role));

/* ─────────────────────────── Mutations ─────────────────────────── */

/**
 * Runs an API mutation and invalidates every cached query on success so all
 * dashboards/lists reflect stock, commission and order changes immediately.
 */
export function useApiMutation<TVars, TData = void>(
  fn: (vars: TVars) => Promise<TData>,
  options?: { onSuccess?: (data: TData, vars: TVars) => void | Promise<void>; invalidate?: boolean },
) {
  const qc = useQueryClient();
  return useMutation<TData, Error, TVars>({
    mutationFn: fn,
    onSuccess: async (data, vars) => {
      if (options?.invalidate !== false) await qc.invalidateQueries();
      await options?.onSuccess?.(data, vars);
    },
  });
}

export function useMarkAllNotificationsRead(profileId: string | undefined) {
  const qc = useQueryClient();
  return useMutation<void, Error, void>({
    mutationFn: () => getApi().notifications.markRead(profileId as string),
    onSuccess: async () => {
      await qc.invalidateQueries();
    },
  });
}

export function useSetCommissionStatus() {
  return useApiMutation<{ entryId: string; status: CommissionStatus }>(({ entryId, status }) => getApi().commissions.setStatus(entryId, status));
}

/* ─────────────────────────── Local helpers ─────────────────────────── */

export function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

/** Triggers a callback on pull-to-refresh by awaiting all active refetches. */
export function useRefresh(): { refreshing: boolean; onRefresh: () => void } {
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = () => {
    setRefreshing(true);
    qc.invalidateQueries()
      .catch(() => undefined)
      .finally(() => setRefreshing(false));
  };
  return { refreshing, onRefresh };
}
