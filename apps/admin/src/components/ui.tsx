'use client';

import React, { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { AlertCircle, Inbox, Loader2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Tone } from '@agriconnect/shared';

/* ─────────────────────────── Button ─────────────────────────── */

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agri-500/40 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer',
  {
    variants: {
      variant: {
        default: 'bg-primary-button text-on-primary shadow-sm hover:bg-agri-700 dark:hover:bg-[#495B1D]',
        secondary: 'bg-agri-100 text-agri-700 hover:bg-agri-200',
        outline: 'border border-line-strong bg-surface text-ink hover:bg-cream-dark',
        ghost: 'text-ink-soft hover:bg-cream-dark hover:text-ink',
        destructive: 'bg-red-600 text-white hover:bg-red-700',
        dangerOutline: 'border border-red-300/80 bg-surface text-red-600 hover:bg-red-50 dark:border-red-900/70 dark:text-red-400 dark:hover:bg-red-950/40',
        link: 'text-agri-600 underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-10 px-4',
        sm: 'h-8 rounded-lg px-3 text-xs',
        lg: 'h-11 px-6',
        icon: 'h-9 w-9',
        iconSm: 'h-7 w-7 rounded-lg',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export function Button({ className, variant, size, loading, children, disabled, type = 'button', ...props }: ButtonProps) {
  return (
    <button type={type} className={cn(buttonVariants({ variant, size }), className)} disabled={disabled || loading} {...props}>
      {loading ? <Loader2 className="animate-spin" /> : null}
      {children}
    </button>
  );
}

/* ─────────────────────────── Card ─────────────────────────── */

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('rounded-2xl border border-line bg-surface shadow-[0_1px_2px_rgba(14,38,26,0.04),0_6px_18px_rgba(14,38,26,0.04)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.28)]', className)}>{children}</div>;
}

export function CardHeader({ title, description, action, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4', className)}>
      <div>
        <div className="text-[15px] font-bold text-ink">{title}</div>
        {description ? <div className="mt-0.5 text-xs text-ink-muted">{description}</div> : null}
      </div>
      {action ? <div className="flex items-center gap-2">{action}</div> : null}
    </div>
  );
}

export function CardContent({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('p-5', className)}>{children}</div>;
}

/* ─────────────────────────── Form controls ─────────────────────────── */

export function Label({ className, children, required }: { className?: string; children: ReactNode; required?: boolean }) {
  return (
    <label className={cn('mb-1.5 block text-xs font-semibold text-ink-soft', className)}>
      {children}
      {required ? <span className="text-red-600"> *</span> : null}
    </label>
  );
}

const controlBase =
  'w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-muted/70 transition-colors focus:border-agri-500 focus:outline-none focus:ring-2 focus:ring-agri-500/20 disabled:cursor-not-allowed disabled:bg-cream-dark disabled:text-ink-muted';

export function Input({ className, error, ...props }: InputHTMLAttributes<HTMLInputElement> & { error?: string }) {
  return (
    <div className="w-full">
      <input className={cn(controlBase, 'h-10', error && 'border-red-400 focus:border-red-500 focus:ring-red-500/20', className)} {...props} />
      {error ? <p className="mt-1 text-xs font-medium text-red-600">{error}</p> : null}
    </div>
  );
}

export function Textarea({ className, error, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { error?: string }) {
  return (
    <div className="w-full">
      <textarea className={cn(controlBase, 'min-h-[84px] py-2 leading-relaxed', error && 'border-red-400', className)} {...props} />
      {error ? <p className="mt-1 text-xs font-medium text-red-600">{error}</p> : null}
    </div>
  );
}

export function Select({ className, error, children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { error?: string }) {
  return (
    <div className="w-full">
      <select className={cn(controlBase, 'h-10 pr-8', error && 'border-red-400', className)} {...props}>
        {children}
      </select>
      {error ? <p className="mt-1 text-xs font-medium text-red-600">{error}</p> : null}
    </div>
  );
}

export function Field({ label, required, error, hint, children, className }: { label?: string; required?: boolean; error?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-3.5', className)}>
      {label ? <Label required={required}>{label}</Label> : null}
      {children}
      {error ? <p className="mt-1 text-xs font-semibold text-danger">{error}</p> : hint ? <p className="mt-1 text-xs text-ink-muted">{hint}</p> : null}
    </div>
  );
}

export function Checkbox({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; disabled?: boolean }) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-2 rounded-lg border border-line px-3 py-2 text-sm hover:bg-cream-dark/60', disabled && 'cursor-not-allowed opacity-60', checked && 'border-agri-500 bg-agri-50')}>
      <input type="checkbox" className="mt-0.5 size-4 accent-agri-600" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="flex-1">{label}</span>
    </label>
  );
}

/* ─────────────────────────── Badge ─────────────────────────── */

const toneClasses: Record<Tone, string> = {
  neutral: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800/70 dark:text-slate-300 dark:border-slate-700',
  info: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60',
  warning: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
  success: 'bg-agri-100 text-agri-700 border-agri-200',
  danger: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/60',
  purple: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800/60',
  green: 'bg-agri-100 text-agri-700 border-agri-200',
};

export function Badge({ tone = 'neutral', children, className, dot = false }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-bold leading-4', toneClasses[tone], className)}>
      {dot ? <span className="size-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}

/* ─────────────────────────── Dialog ─────────────────────────── */

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = 'md',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onOpenChange]);

  if (!open) return null;
  const width = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }[size];
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-overlay p-4 backdrop-blur-[2px] sm:items-center" onMouseDown={(e) => { if (e.target === e.currentTarget) onOpenChange(false); }}>
      <div className={cn('my-6 w-full rounded-2xl border border-line bg-surface shadow-2xl', width)} role="dialog" aria-modal="true" aria-label={title}>
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-ink">{title}</h2>
            {description ? <p className="mt-0.5 text-xs text-ink-muted">{description}</p> : null}
          </div>
          <button type="button" onClick={() => onOpenChange(false)} className="cursor-pointer rounded-lg p-1 text-ink-muted hover:bg-cream-dark hover:text-ink" aria-label="Close dialog">
            <X className="size-4" />
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-5 py-4 scrollbar-thin">{children}</div>
        {footer ? <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-cream/60 px-5 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}

/* ─────────────────────────── Tabs & segmented ─────────────────────────── */

export function Tabs<T extends string>({ value, onChange, tabs, className }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: string; count?: number }[]; className?: string }) {
  return (
    <div className={cn('inline-flex flex-wrap items-center gap-1 rounded-xl border border-line bg-surface p-1', className)}>
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            onClick={() => onChange(t.value)}
            className={cn('cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition-colors', active ? 'bg-primary-button text-on-primary shadow-sm' : 'text-ink-muted hover:bg-cream-dark hover:text-ink')}
          >
            {t.label}
            {t.count !== undefined ? <span className={cn('ml-1.5 rounded-full px-1.5 py-0.5 text-[10px]', active ? 'bg-white/20 text-on-primary' : 'bg-cream-dark text-ink-soft')}>{t.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/* ─────────────────────────── Table primitives ─────────────────────────── */

export function TableWrap({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('overflow-x-auto scrollbar-thin', className)}>
      <table className="w-full min-w-[640px] border-collapse text-left text-sm">{children}</table>
    </div>
  );
}

export function Th({ children, className, align = 'left' }: { children?: ReactNode; className?: string; align?: 'left' | 'right' | 'center' }) {
  return <th className={cn('whitespace-nowrap border-b border-line bg-cream/70 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wide text-ink-muted', align === 'right' && 'text-right', align === 'center' && 'text-center', className)}>{children}</th>;
}

export function Td({ children, className, align = 'left' }: { children?: ReactNode; className?: string; align?: 'left' | 'right' | 'center' }) {
  return <td className={cn('border-b border-line/70 px-4 py-2.5 align-middle text-ink-soft', align === 'right' && 'text-right tabular-nums', align === 'center' && 'text-center', className)}>{children}</td>;
}

/* ─────────────────────────── States ─────────────────────────── */

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton h-4 w-full', className)} />;
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((__, c) => (
            <Skeleton key={c} className={cn('h-5', c === 0 ? 'w-3/4' : c === cols - 1 ? 'w-1/2' : 'w-full')} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, message, action, icon }: { title: string; message?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-agri-100 text-agri-600">{icon ?? <Inbox className="size-6" />}</div>
      <div className="text-sm font-bold text-ink">{title}</div>
      {message ? <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-muted">{message}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ title = 'Could not load data', message, onRetry }: { title?: string; message?: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400"><AlertCircle className="size-6" /></div>
      <div className="text-sm font-bold text-ink">{title}</div>
      {message ? <p className="mt-1 max-w-md text-xs text-ink-muted">{message}</p> : null}
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">{title}</h1>
        {description ? <p className="mt-1 text-sm text-ink-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function StatCard({ label, value, hint, icon, tone = 'green' }: { label: string; value: ReactNode; hint?: string; icon?: ReactNode; tone?: 'green' | 'amber' | 'blue' | 'red' | 'purple' | 'neutral' }) {
  const tones: Record<string, string> = {
    green: 'bg-agri-100 text-agri-600',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400',
    blue: 'bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400',
    red: 'bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400',
    purple: 'bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400',
    neutral: 'bg-slate-100 text-slate-500 dark:bg-slate-800/70 dark:text-slate-300',
  };
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs font-semibold text-ink-muted">{label}</div>
        {icon ? <div className={cn('flex size-8 items-center justify-center rounded-xl', tones[tone])}>{icon}</div> : null}
      </div>
      <div className="mt-1.5 text-2xl font-extrabold tracking-tight text-ink">{value}</div>
      {hint ? <div className="mt-0.5 text-[11px] text-ink-muted">{hint}</div> : null}
    </Card>
  );
}

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const letters = name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
  const cls = { sm: 'size-7 text-[10px]', md: 'size-9 text-xs', lg: 'size-12 text-sm' }[size];
  return <div className={cn('flex shrink-0 items-center justify-center rounded-full bg-agri-100 font-extrabold text-agri-700', cls)}>{letters || '?'}</div>;
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('size-5 animate-spin text-agri-600', className)} />;
}
