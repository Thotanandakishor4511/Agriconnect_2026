'use client';

import React, { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { useAuth } from '@/lib/auth';
import { api } from '@/lib/api';
import { applyAdminThemeToDom, useAdminTheme } from '@/lib/theme';

function ThemeSync() {
  const { mode, systemScheme } = useAdminTheme();
  useEffect(() => {
    applyAdminThemeToDom(mode, systemScheme);
  }, [mode, systemScheme]);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );
  const bootstrap = useAuth((s) => s.bootstrap);
  const setProfile = useAuth((s) => s.setProfile);
  const { dark } = useAdminTheme();

  useEffect(() => {
    void bootstrap();
    try {
      return api.auth.subscribeToAuthStateChange((profile) => {
        // Supabase emits for sign-in / sign-out and token events.
        if (profile) setProfile(profile);
      });
    } catch {
      return undefined;
    }
  }, [bootstrap, setProfile]);

  return (
    <QueryClientProvider client={client}>
      <ThemeSync />
      {children}
      <Toaster position="top-right" theme={dark ? 'dark' : 'light'} richColors closeButton toastOptions={{ duration: 3200 }} />
    </QueryClientProvider>
  );
}
