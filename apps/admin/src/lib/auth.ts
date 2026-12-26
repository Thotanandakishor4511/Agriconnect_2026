'use client';

import { create } from 'zustand';
import type { Profile } from '@agriconnect/shared';
import { api } from './api';

interface AuthState {
  profile: Profile | null;
  ready: boolean;
  bootstrap: () => Promise<void>;
  setProfile: (profile: Profile | null) => void;
  signOut: () => Promise<void>;
}

export const useAuth = create<AuthState>((set) => ({
  profile: null,
  ready: false,
  bootstrap: async () => {
    try {
      const profile = await api.auth.getCurrentAuthenticatedProfile();
      set({ profile, ready: true });
    } catch {
      set({ profile: null, ready: true });
    }
  },
  setProfile: (profile) => set({ profile }),
  signOut: async () => {
    await api.auth.signOutCurrentSession();
    set({ profile: null });
  },
}));
