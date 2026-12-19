'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { AppShell } from '@/components/shell';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const ready = useAuth((s) => s.ready);
  const profile = useAuth((s) => s.profile);

  useEffect(() => {
    if (ready && (!profile || profile.role !== 'admin')) router.replace('/login');
  }, [ready, profile, router]);

  if (!ready || !profile || profile.role !== 'admin') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream">
        <div className="flex flex-col items-center gap-3 text-ink-muted">
          <Loader2 className="size-6 animate-spin text-agri-600" />
          <span className="text-sm font-semibold">{ready ? 'Redirecting to sign in…' : 'Loading workspace…'}</span>
        </div>
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
}
