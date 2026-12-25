'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ORDER_STATUS_LABELS } from '@agriconnect/shared';
import type { UpdateOrderStatusInput } from '@agriconnect/supabase';
import { api } from '@/lib/api';

/** All orders for the admin table. */
export function useAdminOrders() {
  return useQuery({ queryKey: ['orders', 'admin'], queryFn: () => api.orders.listOrders({}) });
}

/** A single order with items, names and history. */
export function useAdminOrder(orderId: string | null) {
  return useQuery({
    queryKey: ['orders', 'admin', orderId],
    queryFn: () => api.orders.getOrderById(orderId as string),
    enabled: !!orderId,
  });
}

/** Moves an order to its next status and refreshes every screen that depends on orders. */
export function useUpdateOrderStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateOrderStatusInput) => api.orders.updateOrderStatusById(input),
    onSuccess: async (_order, input) => {
      toast.success(`Order moved to "${ORDER_STATUS_LABELS[input.status]}"`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['orders'], refetchType: 'active' }),
        queryClient.invalidateQueries({ queryKey: ['admin'], refetchType: 'active' }),
        queryClient.invalidateQueries({ queryKey: ['inventory'], refetchType: 'active' }),
        queryClient.invalidateQueries({ queryKey: ['commissions'], refetchType: 'active' }),
        queryClient.invalidateQueries({ queryKey: ['reports'], refetchType: 'active' }),
      ]);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Could not update the order');
    },
  });
}
