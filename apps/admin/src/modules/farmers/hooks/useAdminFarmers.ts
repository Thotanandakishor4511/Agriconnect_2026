'use client';

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { RegisterFarmerInput, Season } from '@agriconnect/shared';
import { api } from '@/lib/api';

/**
 * Refreshes every admin query that shows farmer numbers on other pages
 * (farmer list/detail, dashboard data, village counts and reports).
 */
function refreshFarmerQueries(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['farmers'], refetchType: 'active' }),
    queryClient.invalidateQueries({ queryKey: ['admin'], refetchType: 'active' }),
    queryClient.invalidateQueries({ queryKey: ['villages'], refetchType: 'active' }),
    queryClient.invalidateQueries({ queryKey: ['reports'], refetchType: 'active' }),
  ]);
}

/** Full farmer list for the admin table, including deactivated accounts. */
export function useAdminFarmers() {
  return useQuery({ queryKey: ['farmers', 'admin'], queryFn: () => api.farmers.listFarmers({ includeInactive: true }) });
}

/** Village list used by the filter bar and the "Register farmer" form. */
export function useAdminVillages(enabled = true) {
  return useQuery({ queryKey: ['villages', 'admin'], queryFn: () => api.locations.listVillages(), enabled });
}

/** Crop list used by the "Register farmer" form and the detail crop picker. */
export function useAdminCrops(enabled = true) {
  return useQuery({ queryKey: ['crops', 'admin'], queryFn: () => api.catalog.listCropCatalog(), enabled });
}

/** One farmer's full detail (contact, mapping, crops, recent orders). */
export function useAdminFarmerDetail(farmerId: string | null) {
  return useQuery({
    queryKey: ['farmers', 'admin', 'detail', farmerId],
    queryFn: () => api.farmers.getFarmerById(farmerId as string),
    enabled: !!farmerId,
  });
}

/** Activates or deactivates a farmer and refreshes all farmer-related queries. */
export function useSetFarmerActive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ farmerId, isActive }: { farmerId: string; isActive: boolean }) =>
      api.farmers.updateFarmerActiveStatusById(farmerId, isActive),
    onSuccess: () => refreshFarmerQueries(queryClient),
    onError: (error) => toast.error(error instanceof Error ? error.message : 'Could not update the farmer'),
  });
}

/** Registers a farmer + login through the Edge Function and refreshes farmer queries. */
export function useRegisterFarmer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RegisterFarmerInput) => api.farmers.registerFarmerByStaff(input),
    onSuccess: () => refreshFarmerQueries(queryClient),
  });
}

/** Adds a crop (season + year) to a farmer and refreshes farmer detail/stat queries. */
export function useAddFarmerCrop() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { farmerId: string; cropId: string; season: Season; year: number }) =>
      api.admin.addCropToFarmerById(input.farmerId, input.cropId, input.season, input.year),
    onSuccess: async () => {
      await refreshFarmerQueries(queryClient);
      toast.success('Crop added to the farmer');
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : 'Could not add the crop'),
  });
}

/** Removes a crop from a farmer and refreshes farmer detail/stat queries. */
export function useRemoveFarmerCrop() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ farmerId, cropId, season, year }: { farmerId: string; cropId: string; season?: Season; year?: number }) =>
      api.admin.removeCropFromFarmerById(farmerId, cropId, season, year),
    onSuccess: async () => {
      await refreshFarmerQueries(queryClient);
      toast.success('Crop removed');
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : 'Could not remove the crop'),
  });
}
