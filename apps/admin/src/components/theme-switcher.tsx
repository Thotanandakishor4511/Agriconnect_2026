'use client';

import React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '@agriconnect/shared';
import { useAdminTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

const OPTIONS: { value: ThemeMode; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
];

/** Theme preference toggle (System / Light / Dark), synced with brand.json. */
export function ThemeSwitcher({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { mode, setMode } = useAdminTheme();
  return (
    <div
      className={cn(
        'inline-flex items-center gap-0.5 rounded-xl border border-line bg-surface p-0.5',
        className,
      )}
      role="radiogroup"
      aria-label="Theme preference"
    >
      {OPTIONS.map((opt) => {
        const active = mode === opt.value;
        const Icon = opt.icon;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`${opt.label} theme`}
            title={`${opt.label} theme`}
            onClick={() => setMode(opt.value)}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition-colors',
              active
                ? 'bg-primary-button text-on-primary shadow-sm'
                : 'text-ink-muted hover:bg-cream-dark hover:text-ink',
            )}
          >
            <Icon className="size-3.5 shrink-0" />
            {!compact ? <span>{opt.label}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
