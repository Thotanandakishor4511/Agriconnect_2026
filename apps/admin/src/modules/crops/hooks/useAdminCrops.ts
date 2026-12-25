'use client';

import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AdminCropInput,
  AdminProblemInput,
  AdminSolutionInput,
  AdminStageInput,
} from '@agriconnect/supabase';
import { api } from '@/lib/api';

/** Full crop calendar tree (crops → stages → problems → solutions → product summary). */
export function useCropCalendars() {
  return useQuery({ queryKey: ['crops', 'calendars'], queryFn: () => api.catalog.listCropCalendars() });
}

/** All products (including paused) used by the solution product picker. */
export function useAdminCropProducts() {
  return useQuery({ queryKey: ['products', 'admin'], queryFn: () => api.catalog.listProductCatalog({ includeInactive: true }) });
}

/** Returns a function that invalidates every crop-related query after writes. */
export function useRefreshCropQueries() {
  const queryClient = useQueryClient();
  return useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['crops'], refetchType: 'active' }),
        queryClient.invalidateQueries({ queryKey: ['admin'], refetchType: 'active' }),
      ]).then(() => undefined),
    [queryClient],
  );
}

/** Creates or updates a crop (name + cover image). */
export function useSaveCrop() {
  return useMutation({ mutationFn: (input: AdminCropInput) => api.admin.saveCropRecord(input) });
}

/** Creates or updates a growth stage inside a crop. */
export function useSaveCropStage() {
  return useMutation({ mutationFn: (input: AdminStageInput) => api.admin.saveCropStageRecord(input) });
}

/** Deletes a growth stage (and its problems/solutions via cascade). */
export function useDeleteCropStage() {
  return useMutation({ mutationFn: (stageId: string) => api.admin.deleteCropStageById(stageId) });
}

/** Creates or updates a crop problem. */
export function useSaveCropProblem() {
  return useMutation({ mutationFn: (input: AdminProblemInput) => api.admin.saveCropProblemRecord(input) });
}

/** Deletes a crop problem (and its solutions via cascade). */
export function useDeleteCropProblem() {
  return useMutation({ mutationFn: (problemId: string) => api.admin.deleteCropProblemById(problemId) });
}

/** Creates or updates a recommended solution for a problem. */
export function useSaveCropSolution() {
  return useMutation({ mutationFn: (input: AdminSolutionInput) => api.admin.saveCropSolutionRecord(input) });
}

/** Deletes one recommended solution from a problem. */
export function useDeleteCropSolution() {
  return useMutation({ mutationFn: (solutionId: string) => api.admin.deleteCropSolutionById(solutionId) });
}
