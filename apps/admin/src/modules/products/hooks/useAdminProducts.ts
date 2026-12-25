'use client';

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { ProductInput, VariantInput } from '@agriconnect/shared';
import { api } from '@/lib/api';

/**
 * Refreshes every admin query that depends on products, brands, categories or stock
 * (product table, taxonomy, inventory, crop calendars and dashboard counts).
 */
function refreshProductQueries(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['products'], refetchType: 'active' }),
    queryClient.invalidateQueries({ queryKey: ['categories'], refetchType: 'active' }),
    queryClient.invalidateQueries({ queryKey: ['brands'], refetchType: 'active' }),
    queryClient.invalidateQueries({ queryKey: ['inventory'], refetchType: 'active' }),
    queryClient.invalidateQueries({ queryKey: ['crops'], refetchType: 'active' }),
    queryClient.invalidateQueries({ queryKey: ['admin'], refetchType: 'active' }),
  ]);
}

/** Full product catalogue for the admin table, including paused products. */
export function useAdminProducts() {
  return useQuery({
    queryKey: ['products', 'admin'],
    queryFn: () => api.catalog.listProductCatalog({ includeInactive: true }),
  });
}

/** Category list used by filters, product form and taxonomy tables. */
export function useAdminCategories() {
  return useQuery({ queryKey: ['categories', 'admin'], queryFn: () => api.catalog.listProductCategories() });
}

/** Brand list used by filters, product form and taxonomy tables. */
export function useAdminBrands() {
  return useQuery({ queryKey: ['brands', 'admin'], queryFn: () => api.catalog.listProductBrands() });
}

/** Publishes or pauses a product and refreshes product-related queries. */
export function useSetProductActive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, isActive }: { productId: string; isActive: boolean }) =>
      api.admin.updateProductActiveStatusById(productId, isActive),
    onSuccess: () => refreshProductQueries(queryClient),
  });
}

/** Creates or updates a product (with its tags) and refreshes product-related queries. */
export function useSaveProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ProductInput) => api.admin.saveProductRecord(input),
    onSuccess: () => refreshProductQueries(queryClient),
  });
}

/** Creates or updates a pack size (variant) and refreshes product/stock queries. */
export function useSaveVariant() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: VariantInput) => api.admin.saveProductVariant(input),
    onSuccess: () => refreshProductQueries(queryClient),
  });
}

/** Activates or pauses one pack size and refreshes product/stock queries. */
export function useSetVariantActive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ variantId, isActive }: { variantId: string; isActive: boolean }) =>
      api.admin.updateProductVariantActiveStatusById(variantId, isActive),
    onSuccess: () => refreshProductQueries(queryClient),
  });
}

/** Creates or updates a category and refreshes product/taxonomy queries. */
export function useSaveCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id?: string; name: string; parent_id: string | null }) =>
      api.admin.saveProductCategory(input),
    onSuccess: () => refreshProductQueries(queryClient),
  });
}

/** Creates or updates a brand and refreshes product/taxonomy queries. */
export function useSaveBrand() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id?: string; name: string; logo_url?: string | null }) =>
      api.admin.saveProductBrand(input),
    onSuccess: () => refreshProductQueries(queryClient),
  });
}

/** Deletes an unused brand and refreshes product/taxonomy queries. */
export function useDeleteBrand() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (brandId: string) => api.admin.deleteProductBrandById(brandId),
    onSuccess: () => refreshProductQueries(queryClient),
  });
}
