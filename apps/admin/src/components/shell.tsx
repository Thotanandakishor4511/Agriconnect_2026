'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  BarChart3,
  Bell,
  Boxes,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  Clock,
  HelpCircle,
  IndianRupee,
  Leaf,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Package,
  RotateCcw,
  ShieldCheck,
  ShoppingCart,
  Sprout,
  Users,
  X,
} from 'lucide-react';
import { APP_NAME, ROLE_LABELS, TAGLINE, currentSeasonLabel } from '@agriconnect/shared';
import { api, isDemoMode } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { Avatar, Button, Dialog } from './ui';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: string;
}

export const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard', icon: BarChart3, group: 'Overview' },
  { href: '/orders', label: 'Orders', icon: ShoppingCart, group: 'Operations' },
  { href: '/inventory', label: 'Inventory', icon: Boxes, group: 'Operations' },
  { href: '/farmers', label: 'Farmers', icon: Sprout, group: 'Operations' },
  { href: '/commissions', label: 'Commissions', icon: IndianRupee, group: 'Operations' },
  { href: '/users', label: 'Team & Users', icon: Users, group: 'Network' },
  { href: '/villages', label: 'Villages', icon: MapPin, group: 'Network' },
  { href: '/attendance', label: 'Attendance', icon: Clock, group: 'Network' },
  { href: '/visits', label: 'Field Visits', icon: CalendarClock, group: 'Network' },
  { href: '/queries', label: 'Farmer Queries', icon: HelpCircle, group: 'Support' },
  { href: '/consultations', label: 'Consultations', icon: MessageSquare, group: 'Support' },
  { href: '/products', label: 'Products', icon: Package, group: 'Catalog' },
  { href: '/crops', label: 'Crop Content', icon: Leaf, group: 'Catalog' },
  { href: '/reports', label: 'Reports', icon: ClipboardList, group: 'Insights' },
];

const GROUPS = ['Overview', 'Operations', 'Network', 'Support', 'Catalog', 'Insights'];

const PAGE_META: Record<string, { title: string; subtitle: string }> = {
  '/dashboard': { title: 'Dashboard', subtitle: 'Live pulse of farmers, orders, stock and field teams' },
  '/orders': { title: 'Orders', subtitle: 'Review, move and settle every order across sources' },
  '/inventory': { title: 'Inventory', subtitle: 'Available vs reserved stock, ledger and adjustments' },
  '/farmers': { title: 'Farmers', subtitle: 'Directory of farmers with crops, spend and mapping' },
  '/commissions': { title: 'Commissions', subtitle: 'Rules engine, ledger and settlement' },
  '/users': { title: 'Team & Users', subtitle: 'Admins, channel partners, agronomists and farmers' },
  '/villages': { title: 'Villages', subtitle: 'Village master, CP assignment and agronomist coverage' },
  '/attendance': { title: 'Attendance', subtitle: 'Daily check-ins of channel partners and agronomists' },
  '/visits': { title: 'Field Visits', subtitle: 'One-village-per-day timetable and visit reports' },
  '/queries': { title: 'Farmer Queries', subtitle: 'Agronomy questions raised by farmers' },
  '/consultations': { title: 'Consultations', subtitle: 'Call and field-visit requests from farmers' },
  '/products': { title: 'Products', subtitle: 'Categories, brands, products, variants, stock & images' },
  '/crops': { title: 'Crop Content', subtitle: 'Crop calendar: crop → stage → problem → solution → product' },
  '/reports': { title: 'Reports', subtitle: 'Eight operational reports with range filters and CSV export' },
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const profile = useAuth((s) => s.profile);
  const signOut = useAuth((s) => s.signOut);
  const clearProfile = useAuth.setState;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const meta = PAGE_META[Object.keys(PAGE_META).find((k) => pathname.startsWith(k)) ?? '/dashboard'] ?? PAGE_META['/dashboard'];

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  if (!profile || profile.role !== 'admin') return null;

  const doSignOut = async () => {
    await signOut();
    queryClient.clear();
    toast.success('Signed out');
    router.replace('/login');
  };

  const doReset = async () => {
    setResetting(true);
    try {
      await api.admin.resetDemo();
      queryClient.clear();
      clearProfile({ profile: null, ready: true });
      setResetOpen(false);
      toast.success('Demo data reset to the seeded snapshot');
      router.replace('/login');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not reset demo data');
    } finally {
      setResetting(false);
    }
  };

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <div className="flex size-10 items-center justify-center rounded-xl bg-agri-600 text-white shadow-sm">
          <Leaf className="size-5" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-base font-extrabold tracking-tight text-ink">{APP_NAME}</div>
          <div className="flex items-center gap-1 text-[11px] font-semibold text-agri-700">
            <ShieldCheck className="size-3" /> Admin Console
          </div>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-4 scrollbar-thin" aria-label="Main navigation">
        {GROUPS.map((group) => {
          const items = NAV_ITEMS.filter((i) => i.group === group);
          return (
            <div key={group} className="mb-4">
              <div className="mb-1 px-3 text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">{group}</div>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        'flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold transition-colors',
                        active ? 'bg-agri-600 text-white shadow-sm' : 'text-ink-soft hover:bg-agri-100/70 hover:text-ink',
                      )}
                      aria-current={active ? 'page' : undefined}
                    >
                      <Icon className={cn('size-4', active ? 'text-white' : 'text-ink-muted')} />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
      <div className="border-t border-line p-3">
        <div className="flex items-center gap-2.5 rounded-xl bg-cream/70 px-3 py-2">
          <Avatar name={profile.full_name} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-bold text-ink">{profile.full_name}</div>
            <div className="truncate text-[11px] text-ink-muted">{ROLE_LABELS[profile.role]}</div>
          </div>
          <button type="button" onClick={() => void doSignOut()} className="cursor-pointer rounded-lg p-1.5 text-ink-muted hover:bg-white hover:text-red-600" aria-label="Sign out" title="Sign out">
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-cream">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-line bg-white lg:block">{sidebar}</aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-[#0E261A]/45 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 border-r border-line bg-white shadow-2xl">
            <button type="button" onClick={() => setMobileOpen(false)} className="absolute right-3 top-4 z-10 rounded-lg p-1.5 text-ink-muted hover:bg-cream-dark" aria-label="Close navigation">
              <X className="size-4" />
            </button>
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
        <header className="sticky top-0 z-20 border-b border-line bg-cream/85 backdrop-blur">
          <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
            <button type="button" onClick={() => setMobileOpen(true)} className="cursor-pointer rounded-xl border border-line bg-white p-2 text-ink-soft lg:hidden" aria-label="Open navigation">
              <Menu className="size-4" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-lg font-extrabold tracking-tight text-ink">{meta.title}</h1>
                <span className="hidden rounded-full border border-agri-200 bg-agri-50 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-agri-700 sm:inline-flex">
                  {isDemoMode ? 'Demo mode' : 'Supabase live'}
                </span>
              </div>
              <p className="hidden truncate text-xs text-ink-muted sm:block">{meta.subtitle}</p>
            </div>
            <div className="hidden items-center gap-2 md:flex">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-[11px] font-bold text-ink-soft">
                <CalendarDays className="size-3.5 text-agri-600" /> {currentSeasonLabel()}
              </span>
              <Link href="/queries" className="inline-flex size-9 items-center justify-center rounded-xl border border-line bg-white text-ink-soft hover:bg-cream-dark" aria-label="Open farmer queries" title="Farmer queries">
                <Bell className="size-4" />
              </Link>
              {isDemoMode ? (
                <Button variant="outline" size="sm" onClick={() => setResetOpen(true)} title="Reset demo data">
                  <RotateCcw className="size-3.5" /> Reset demo
                </Button>
              ) : null}
            </div>
            <Button variant="ghost" size="icon" onClick={() => void doSignOut()} className="md:hidden" aria-label="Sign out">
              <LogOut />
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 sm:py-6">{children}</main>

        <footer className="border-t border-line px-6 py-4 text-center text-[11px] text-ink-muted">
          {APP_NAME} · {TAGLINE} · {isDemoMode ? 'Demo engine persisted in this browser' : 'Connected to Supabase'}
        </footer>
      </div>

      <Dialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset demo data?"
        description="Restores the seeded snapshot and signs you out."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setResetOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" loading={resetting} onClick={() => void doReset()}>
              <RotateCcw /> Reset everything
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-ink-soft">
          Any users, villages, products, stock movements, orders, commissions and status changes you made in demo mode will be discarded. This only affects the demo data stored in this browser.
        </p>
      </Dialog>
    </div>
  );
}
