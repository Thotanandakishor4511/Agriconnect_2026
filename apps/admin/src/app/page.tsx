'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/auth';

export default function Home() {
  const router = useRouter();
  const ready = useAuth((s) => s.ready);
  const profile = useAuth((s) => s.profile);

  useEffect(() => {
    if (!ready) return;
    router.replace(profile && profile.role === 'admin' ? '/dashboard' : '/login');
  }, [ready, profile, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-cream">
      <div className="flex flex-col items-center gap-3 text-ink-muted">
        <Loader2 className="size-6 animate-spin text-agri-600" />
        <span className="text-sm font-semibold">Opening Agri Connect Admin…</span>
      </div>
    </div>
  );
}
