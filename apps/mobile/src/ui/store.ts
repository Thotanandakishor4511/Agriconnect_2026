import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Profile } from '@agriconnect/shared';
import { getApi } from '@agriconnect/supabase';

/* ─────────────────────────── Auth store ─────────────────────────── */

interface AuthState {
  profile: Profile | null;
  hydrated: boolean;
  setProfile: (profile: Profile | null) => void;
  bootstrap: () => Promise<void>;
  signOut: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  profile: null,
  hydrated: false,
  setProfile: (profile) => set({ profile }),
  bootstrap: async () => {
    try {
      const profile = await getApi().auth.getCurrentAuthenticatedProfile();
      set({ profile, hydrated: true });
    } catch {
      set({ profile: null, hydrated: true });
    }
  },
  signOut: async () => {
    try {
      await getApi().auth.signOutCurrentSession();
    } finally {
      set({ profile: null });
      useCartStore.getState().clear();
    }
  },
}));

/* ─────────────────────────── Cart store ─────────────────────────── */

export interface CartItem {
  variantId: string;
  productId: string;
  productName: string;
  packSize: string;
  price: number;
  imageUrl?: string | null;
  qty: number;
  maxQty: number;
}

interface CartState {
  items: CartItem[];
  /** Farmer the cart belongs to (set explicitly when staff buy on behalf of a farmer). */
  farmerId: string | null;
  farmerName: string | null;
  deliveryAddress: string;
  villageId: string | null;
  addItem: (item: Omit<CartItem, 'qty'> & { qty?: number }) => void;
  setQty: (variantId: string, qty: number) => void;
  removeItem: (variantId: string) => void;
  setContext: (ctx: { farmerId: string | null; farmerName: string | null; deliveryAddress?: string; villageId?: string | null }) => void;
  setDelivery: (patch: { deliveryAddress?: string; villageId?: string | null }) => void;
  clear: () => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      farmerId: null,
      farmerName: null,
      deliveryAddress: '',
      villageId: null,
      addItem: (item) =>
        set((state) => {
          if (item.maxQty <= 0) return state;
          const qty = Math.max(1, item.qty ?? 1);
          const existing = state.items.find((i) => i.variantId === item.variantId);
          if (existing) {
            return {
              items: state.items.map((i) =>
                i.variantId === item.variantId
                  ? { ...i, ...item, qty: Math.min(item.maxQty, i.qty + qty) }
                  : i,
              ),
            };
          }
          return { items: [...state.items, { ...item, qty: Math.min(item.maxQty, qty) }] };
        }),
      setQty: (variantId, qty) =>
        set((state) => ({
          items: state.items
            .map((i) => (i.variantId === variantId ? { ...i, qty: Math.max(0, Math.min(i.maxQty, qty)) } : i))
            .filter((i) => i.qty > 0),
        })),
      removeItem: (variantId) => set((state) => ({ items: state.items.filter((i) => i.variantId !== variantId) })),
      setContext: ({ farmerId, farmerName, deliveryAddress, villageId }) =>
        set((state) => {
          const changed = state.farmerId !== farmerId;
          if (changed) {
            return {
              farmerId,
              farmerName,
              items: [],
              deliveryAddress: deliveryAddress ?? '',
              villageId: villageId ?? null,
            };
          }
          return {
            farmerId,
            farmerName,
            deliveryAddress: deliveryAddress ?? state.deliveryAddress,
            villageId: villageId ?? state.villageId,
          };
        }),
      setDelivery: (patch) => set((state) => ({ ...state, ...patch })),
      clear: () => set({ items: [], farmerId: null, farmerName: null, deliveryAddress: '', villageId: null }),
    }),
    {
      name: 'agriconnect.cart.v1',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);

export function cartSubtotal(items: CartItem[]): number {
  return items.reduce((sum, i) => sum + i.price * i.qty, 0);
}

export function cartCount(items: CartItem[]): number {
  return items.reduce((sum, i) => sum + i.qty, 0);
}
