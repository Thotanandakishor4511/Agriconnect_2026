'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowRight, BarChart3, Boxes, Leaf, ShieldCheck, Sprout, Wallet, MapPin, CheckCircle2, AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react';
import { ADMIN_EMAIL, ADMIN_PASSWORD, APP_NAME, ROLE_LABELS, TAGLINE, emailLoginSchema } from '@agriconnect/shared';
import { api, isDemoMode } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button, Card, Field, Input } from '@/components/ui';

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const ready = useAuth((s) => s.ready);
  const profile = useAuth((s) => s.profile);
  const setProfile = useAuth((s) => s.setProfile);

  const [email, setEmail] = useState(isDemoMode ? ADMIN_EMAIL : '');
  const [password, setPassword] = useState(isDemoMode ? ADMIN_PASSWORD : '');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (ready && profile && profile.role === 'admin') router.replace('/dashboard');
  }, [ready, profile, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = emailLoginSchema.safeParse({ email: email.trim(), password });
    if (!parsed.success) {
      const map: typeof errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] === 'email' ? 'email' : 'password';
        map[key] = issue.message;
      }
      setErrors(map);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const p = await api.auth.signInWithPassword(parsed.data.email, parsed.data.password);
      if (p.role !== 'admin') {
        await api.auth.signOut();
        setErrors({ form: `This account belongs to a ${ROLE_LABELS[p.role]}. Please use the ${ROLE_LABELS[p.role]} app.` });
        return;
      }
      queryClient.clear();
      setProfile(p);
      toast.success(`Welcome back, ${p.full_name.split(' ')[0]}!`);
      router.replace('/dashboard');
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Sign in failed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-agri-700 via-agri-600 to-[#2E9A62] p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 size-96 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-2xl bg-white text-agri-600 shadow-lg">
            <Leaf className="size-6" />
          </div>
          <div>
            <div className="text-xl font-extrabold tracking-tight">{APP_NAME}</div>
            <div className="text-xs text-white/80">{TAGLINE}</div>
          </div>
        </div>

        <div className="relative max-w-lg">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
            <ShieldCheck className="size-3.5" /> Branch Admin Console
          </div>
          <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight">
            Run your agri-input network from one calm dashboard.
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-white/85">
            Farmers order through the AgriConnect app with COD, channel partners deliver, agronomists advise — and the admin console keeps stock, commissions, visits and queries in sync.
          </p>
          <div className="mt-8 grid grid-cols-2 gap-3">
            {[
              { icon: Sprout, label: 'Farmer & crop registry' },
              { icon: Boxes, label: 'Stock reserve · deduct · release' },
              { icon: Wallet, label: 'Role-based commissions' },
              { icon: MapPin, label: 'Villages, CPs & agronomists' },
              { icon: BarChart3, label: 'Live KPIs & 8 reports' },
              { icon: CheckCircle2, label: 'COD & payment tracking' },
            ].map((f) => (
              <div key={f.label} className="flex items-center gap-2.5 rounded-xl bg-white/10 px-3 py-2.5 text-[13px] font-semibold">
                <f.icon className="size-4 shrink-0" />
                {f.label}
              </div>
            ))}
          </div>
        </div>

        <div className="relative text-xs text-white/70">
          {isDemoMode
            ? "Demo mode runs a full in-browser data engine seeded with Maharashtra's Nashik & Pune belt."
            : 'Connected to your Supabase project — every record you add here is stored in Postgres.'}
        </div>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center bg-cream px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <div className="flex size-10 items-center justify-center rounded-xl bg-agri-600 text-white">
              <Leaf className="size-5" />
            </div>
            <div>
              <div className="text-lg font-extrabold text-ink">{APP_NAME} Admin</div>
              <div className="text-xs text-ink-muted">{TAGLINE}</div>
            </div>
          </div>

          <Card className="p-6 sm:p-8">
            <h2 className="text-2xl font-extrabold tracking-tight text-ink">Sign in</h2>
            <p className="mt-1 text-sm text-ink-muted">Use your admin work account to continue.</p>

            {errors.form ? (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-700" role="alert">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{errors.form}</span>
              </div>
            ) : null}

            <form onSubmit={(e) => void submit(e)} className="mt-5" noValidate>
              <Field label="Work email" required error={errors.email}>
                <Input
                  type="email"
                  autoComplete="username"
                  placeholder={isDemoMode ? 'admin@agriconnect.demo' : 'you@example.com'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  error={errors.email}
                  autoFocus
                />
              </Field>
              <Field label="Password" required error={errors.password}>
                <div className="relative">
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    error={errors.password}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-[9px] cursor-pointer rounded-md p-1 text-ink-muted hover:text-ink"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </Field>

              <Button type="submit" size="lg" className="mt-2 w-full" loading={busy} disabled={busy}>
                {busy ? 'Signing in…' : 'Sign in to Admin Console'} {!busy ? <ArrowRight /> : null}
              </Button>
            </form>

            <div className="mt-6 rounded-xl border border-dashed border-line bg-cream/70 p-4">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                {isDemoMode ? 'Demo credentials' : 'Supabase live mode'}
              </div>
              {isDemoMode ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(ADMIN_EMAIL);
                      setPassword(ADMIN_PASSWORD);
                      setErrors({});
                    }}
                    className="mt-2 flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-left text-[13px] text-ink-soft ring-1 ring-line transition-colors hover:bg-agri-50"
                  >
                    <span>
                      <span className="font-bold text-ink">{ADMIN_EMAIL}</span> · <span className="font-mono font-bold text-ink">{ADMIN_PASSWORD}</span>
                    </span>
                    <span className="shrink-0 text-[11px] font-extrabold text-agri-700">Use</span>
                  </button>
                  <p className="mt-2 text-[11.5px] leading-relaxed text-ink-muted">
                    Demo mode is active: data lives in this browser and can be reset from the top bar. Channel partners, agronomists and farmers sign in through their mobile apps.
                  </p>
                </>
              ) : (
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-muted">
                  Sign in with your Supabase admin account. Staff accounts you add in Team &amp; users and farmer accounts created from the mobile apps get real Supabase Auth logins.
                </p>
              )}
            </div>
          </Card>

          <p className="mt-5 text-center text-xs text-ink-muted">
            {APP_NAME} · Farmers Digital Marketplace & Agriculture Management Platform
          </p>
        </div>
      </div>
    </div>
  );
}
