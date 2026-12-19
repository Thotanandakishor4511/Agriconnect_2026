'use client';

import React, { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { useAuth } from '@/lib/auth';
import { api } from '@/lib/api';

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

  useEffect(() => {
    void bootstrap();
    try {
      return api.auth.onAuthStateChange((profile) => {
        // Demo mode emits for every sign-in / sign-out; Supabase emits for token events too.
        if (profile) setProfile(profile);
      });
    } catch {
      return undefined;
    }
  }, [bootstrap, setProfile]);

  return (
    <QueryClientProvider client={client}>
      {children}
      <Toaster position="top-right" richColors closeButton toastOptions={{ duration: 3200 }} />
    </QueryClientProvider>
  );
}
