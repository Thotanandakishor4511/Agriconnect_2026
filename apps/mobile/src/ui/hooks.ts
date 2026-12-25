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
  useAuthedQuery(['farmer-dashboard', profileId], () => getApi().dashboard.getFarmerDashboardByProfileId(profileId as string), { enabled: !!profileId });

export const useChannelPartnerDashboard = (profileId: string | undefined) =>
  useAuthedQuery(['channel-partner-dashboard', profileId], () => getApi().dashboard.getChannelPartnerDashboardByProfileId(profileId as string), { enabled: !!profileId });

export const useAgronomistDashboard = (profileId: string | undefined) =>
  useAuthedQuery(['agronomist-dashboard', profileId], () => getApi().dashboard.getAgronomistDashboardByProfileId(profileId as string), { enabled: !!profileId });

export const useProducts = (filters: ProductFilters = {}, enabled = true) =>
  useAuthedQuery(['products', filters], () => getApi().catalog.listProductCatalog(filters), { enabled });

export const useProduct = (id: string | undefined) =>
  useAuthedQuery(['product', id], () => getApi().catalog.getProductById(id as string), { enabled: !!id });

export const useCategories = () => useAuthedQuery(['categories'], () => getApi().catalog.listProductCategories());
export const useBrands = () => useAuthedQuery(['brands'], () => getApi().catalog.listProductBrands());
export const useCrops = () => useAuthedQuery(['crops'], () => getApi().catalog.listCropCatalog());
export const useCropCalendars = () => useAuthedQuery(['crop-calendars'], () => getApi().catalog.listCropCalendars());
export const useVillages = () => useAuthedQuery(['villages'], () => getApi().locations.listVillages());

export const useOrders = (params: OrderListParams = {}, enabled = true) =>
  useAuthedQuery(['orders', params], () => getApi().orders.listOrders(params), { enabled });

export const useOrder = (id: string | undefined) =>
  useAuthedQuery(['order', id], () => getApi().orders.getOrderById(id as string), { enabled: !!id });

export const useFarmers = (params: FarmerListParams = {}, enabled = true) =>
  useAuthedQuery(['farmers', params], () => getApi().farmers.listFarmers(params), { enabled });

export const useFarmer = (farmerId: string | undefined) =>
  useAuthedQuery<FarmerDetail | null>(['farmer', farmerId], () => getApi().farmers.getFarmerById(farmerId as string), { enabled: !!farmerId });

export const useFarmerByProfile = (profileId: string | undefined) =>
  useAuthedQuery(['farmer-by-profile', profileId], () => getApi().farmers.getFarmerByProfileId(profileId as string), { enabled: !!profileId });

export const useNotifications = (profileId: string | undefined) =>
  useAuthedQuery(['notifications', profileId], () => getApi().notifications.listNotificationsByProfileId(profileId as string), { enabled: !!profileId });

export const useQueriesList = (profile: Profile | undefined, search?: string) =>
  useAuthedQuery<QueryRow[]>(['queries', profile?.id, profile?.role, search ?? ''], () => getApi().queries.listFarmerQueries({ profile: profile as Profile, search }), {
    enabled: !!profile,
  });

export const useConsultationsList = (profile: Profile | undefined) =>
  useAuthedQuery(['consultations', profile?.id], () => getApi().consultations.listConsultationRequests(profile as Profile), { enabled: !!profile });

export const useCommissionSummary = (profileId: string | undefined, range: ReportRange = 'yearly') =>
  useAuthedQuery(['commission-summary', profileId, range], () => getApi().commissions.getCommissionSummaryByProfileId(profileId as string, range), {
    enabled: !!profileId,
  });

export const useCommissionRules = () => useAuthedQuery(['commission-rules'], () => getApi().commissions.listCommissionRules());

export const useCommissionEntries = (params: CommissionListParams = {}, enabled = true) =>
  useAuthedQuery(['commission-entries', params], () => getApi().commissions.listCommissionEntries(params), { enabled });

export const useTodayAttendance = (profileId: string | undefined) =>
  useAuthedQuery(['attendance-today', profileId], () => getApi().attendance.getTodayAttendanceByProfileId(profileId as string), { enabled: !!profileId });

export const useAttendanceList = (params: AttendanceListParams = {}, enabled = true) =>
  useAuthedQuery(['attendance', params], () => getApi().attendance.listAttendanceRecords(params), { enabled });

export const useVisitSchedules = (params: VisitScheduleParams = {}, enabled = true) =>
  useAuthedQuery(['visit-schedules', params], () => getApi().visits.listVisitSchedules(params), { enabled });

export const useVisitReports = (params: VisitReportParams = {}, enabled = true) =>
  useAuthedQuery(['visit-reports', params], () => getApi().visits.listVisitReports(params), { enabled });

export const useInventory = (params: { search?: string; stockStatus?: StockStatus } = {}, enabled = true) =>
  useAuthedQuery(['inventory', params], () => getApi().inventory.listInventoryStock(params), { enabled });

export const useStockLedger = (params: { variantId?: string; limit?: number } = {}, enabled = true) =>
  useAuthedQuery(['stock-ledger', params], () => getApi().inventory.listStockLedgerEntries(params), { enabled });

export const useReport = (reportId: ReportId, range: ReportRange) =>
  useAuthedQuery(['report', reportId, range], () => getApi().reports.getReportResultById(reportId, range));

export const useUsers = (role?: Role) => useAuthedQuery(['users', role ?? 'all'], () => getApi().admin.listUserProfiles(role));

/* ─────────────────────────── Mutations ─────────────────────────── */

/**
 * Runs an API mutation and invalidates active cached queries on success so
 * visible dashboards/lists reflect stock, commission and order changes immediately
 * while marking inactive queries stale until their next mount.
 */
export function useApiMutation<TVars, TData = void>(
  fn: (vars: TVars) => Promise<TData>,
  options?: {
    onSuccess?: (data: TData, vars: TVars) => void | Promise<void>;
    invalidate?: boolean;
    invalidateKeys?: QueryKey[];
  },
) {
  const qc = useQueryClient();
  return useMutation<TData, Error, TVars>({
    mutationFn: fn,
    onSuccess: async (data, vars) => {
      if (options?.invalidate !== false) {
        if (options?.invalidateKeys?.length) {
          await Promise.all(
            options.invalidateKeys.map((queryKey) => qc.invalidateQueries({ queryKey, refetchType: 'active' })),
          );
        } else {
          await qc.invalidateQueries({ refetchType: 'active' });
        }
      }
      await options?.onSuccess?.(data, vars);
    },
  });
}

export function useMarkAllNotificationsRead(profileId: string | undefined) {
  const qc = useQueryClient();
  return useMutation<void, Error, void>({
    mutationFn: () => getApi().notifications.markNotificationsReadByProfileId(profileId as string),
    onSuccess: async () => {
      if (profileId) {
        await Promise.all([
          qc.invalidateQueries({ queryKey: ['notifications', profileId], refetchType: 'active' }),
          qc.invalidateQueries({ queryKey: ['farmer-dashboard', profileId], refetchType: 'active' }),
          qc.invalidateQueries({ queryKey: ['channel-partner-dashboard', profileId], refetchType: 'active' }),
          qc.invalidateQueries({ queryKey: ['agronomist-dashboard', profileId], refetchType: 'active' }),
        ]);
      } else {
        await qc.invalidateQueries({ queryKey: ['notifications'], refetchType: 'active' });
      }
    },
  });
}

export function useSetCommissionStatus() {
  return useApiMutation<{ entryId: string; status: CommissionStatus }>(({ entryId, status }) => getApi().commissions.updateCommissionEntryStatusById(entryId, status));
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

/** Triggers a callback on pull-to-refresh by awaiting active refetches. */
export function useRefresh(): { refreshing: boolean; onRefresh: () => void } {
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = () => {
    setRefreshing(true);
    qc.invalidateQueries({ refetchType: 'active' })
      .catch(() => undefined)
      .finally(() => setRefreshing(false));
  };
  return { refreshing, onRefresh };
}
