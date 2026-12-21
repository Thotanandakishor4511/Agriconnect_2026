import { DISCOUNT_RATE, DISCOUNT_THRESHOLD, ORDER_TRANSITIONS } from './constants';
import type {
  CommissionRule,
  OrderStatus,
  ReportRange,
  Season,
  StockStatus,
} from './types';

export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

export function titleCase(value: string): string {
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Formats using the Indian numbering system: ₹1,25,000. */
export function formatCurrency(amount: number, opts?: { decimals?: boolean }): string {
  const decimals = opts?.decimals ?? !Number.isInteger(amount);
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: decimals ? 2 : 0,
    minimumFractionDigits: decimals ? 2 : 0,
  }).format(amount || 0);
  return `₹${formatted}`;
}

export function formatCompactCurrency(amount: number): string {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)} L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}K`;
  return `₹${Math.round(amount)}`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-IN').format(value || 0);
}

function asDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDate(value: string | Date | null | undefined, withYear = true): string {
  if (!value) return '—';
  const d = asDate(value);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${withYear ? ` ${d.getFullYear()}` : ''}`;
}

export function formatTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const d = asDate(value);
  if (Number.isNaN(d.getTime())) return '—';
  let hours = d.getHours();
  const minutes = d.getMinutes().toString().padStart(2, '0');
  const suffix = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${suffix}`;
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  return `${formatDate(value)} · ${formatTime(value)}`;
}

export function timeAgo(value: string | Date): string {
  const diff = Date.now() - asDate(value).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(value, false);
}

/** Local-date key `YYYY-MM-DD` (avoids UTC off-by-one issues for attendance & visits). */
export function toDateKey(date: Date | string = new Date()): string {
  const d = asDate(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDays(date: Date | string, days: number): Date {
  const d = new Date(asDate(date).getTime());
  d.setDate(d.getDate() + days);
  return d;
}

export function daysBetween(from: string | Date, to: string | Date = new Date()): number {
  const a = new Date(asDate(from).getTime());
  const b = new Date(asDate(to).getTime());
  a.setHours(0, 0, 0, 0);
  b.setHours(0, 0, 0, 0);
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

/** Start of the reporting range (Monday-based week, quarter, year). */
export function rangeStart(range: ReportRange, now: Date = new Date()): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  switch (range) {
    case 'weekly': {
      const day = (d.getDay() + 6) % 7; // Monday = 0
      d.setDate(d.getDate() - day);
      return d;
    }
    case 'monthly':
      return new Date(d.getFullYear(), d.getMonth(), 1);
    case 'quarterly':
      return new Date(d.getFullYear(), Math.floor(d.getMonth() / 3) * 3, 1);
    case 'yearly':
      return new Date(d.getFullYear(), 0, 1);
    default:
      return d;
  }
}

/** Indian agricultural season for a given date. */
export function getCurrentSeason(now: Date = new Date()): { season: Season; year: number } {
  const m = now.getMonth() + 1; // 1-12
  const y = now.getFullYear();
  if (m >= 6 && m <= 10) return { season: 'Kharif', year: y };
  if (m >= 11) return { season: 'Rabi', year: y };
  if (m <= 3) return { season: 'Rabi', year: y - 1 };
  return { season: 'Summer', year: y };
}

export function currentSeasonLabel(now: Date = new Date()): string {
  const { season, year } = getCurrentSeason(now);
  return `${season} ${year}`;
}

export function isCurrentSeason(season: string, year: number, now: Date = new Date()): boolean {
  const cur = getCurrentSeason(now);
  return cur.season === season && cur.year === year;
}

/** Calendar start date of the current agricultural season. */
export function seasonStart(now: Date = new Date()): Date {
  const { season, year } = getCurrentSeason(now);
  if (season === 'Kharif') return new Date(year, 5, 1);
  if (season === 'Rabi') return new Date(year, 10, 1);
  if (season === 'Summer') return new Date(year, 3, 1);
  return new Date(year, 0, 1);
}

export function discountFor(subtotal: number): number {
  if (subtotal < DISCOUNT_THRESHOLD) return 0;
  return Math.round(subtotal * DISCOUNT_RATE);
}

export function computeOrderTotals(items: { price: number; qty: number }[]): {
  subtotal: number;
  discount: number;
  total: number;
} {
  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const discount = discountFor(subtotal);
  return { subtotal, discount, total: subtotal - discount };
}

export function nextOrderStatuses(status: OrderStatus): OrderStatus[] {
  return ORDER_TRANSITIONS[status] ?? [];
}

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return (ORDER_TRANSITIONS[from] ?? []).includes(to);
}

export function stockStatusFor(available: number, threshold: number): StockStatus {
  if (available <= 0) return 'out_of_stock';
  if (available <= threshold) return 'low_stock';
  return 'in_stock';
}

export function formatCommissionRate(rule: Pick<CommissionRule, 'rate_type' | 'rate_value'>): string {
  return rule.rate_type === 'percentage' ? `${rule.rate_value}%` : formatCurrency(rule.rate_value);
}

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

/** Normalises Indian mobile numbers to 10 digits. */
export function normalizePhone(input: string): string {
  const digits = (input || '').replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) return digits.slice(-10);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

export function isValidPhone(input: string): boolean {
  return /^[6-9]\d{9}$/.test(normalizePhone(input));
}

export function isValidEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input);
}

export function formatPhone(input: string): string {
  const p = normalizePhone(input);
  return p.length === 10 ? `+91 ${p.slice(0, 5)} ${p.slice(5)}` : input;
}

/** Phone OTP logins map to a synthetic email so Supabase email/password auth can be used alongside mobile login. */
export function phoneToEmail(phone: string): string {
  return `${normalizePhone(phone)}@otp.agriconnect.demo`;
}

export function monthShort(date: Date | string): string {
  return MONTHS[asDate(date).getMonth()];
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function percentChange(current: number, previous: number): number {
  if (!previous) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
}
