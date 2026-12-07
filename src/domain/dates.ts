import type { ISODate } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

export const TR_MONTHS = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
] as const;

export function toISO(y: number, m: number, d: number): ISODate {
  return `${y}-${pad(m)}-${pad(d)}`;
}

export function parseISO(iso: ISODate): { y: number; m: number; d: number } {
  const [y, m, d] = iso.split('-').map(Number);
  return { y: y ?? 1970, m: m ?? 1, d: d ?? 1 };
}

export function todayISO(now: Date = new Date()): ISODate {
  return toISO(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** m: 1-12 */
export function daysInMonth(y: number, m: number): number {
  return new Date(y, m, 0).getDate();
}

export function monthKey(iso: ISODate): string {
  return iso.slice(0, 7);
}

export function addDaysISO(iso: ISODate, n: number): ISODate {
  const { y, m, d } = parseISO(iso);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return toISO(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function addMonthsKey(key: string, n: number): string {
  const [y, m] = key.split('-').map(Number);
  const idx = (y ?? 1970) * 12 + ((m ?? 1) - 1) + n;
  return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}`;
}

export function diffMonths(fromKey: string, toKey: string): number {
  const [y1, m1] = fromKey.split('-').map(Number);
  const [y2, m2] = toKey.split('-').map(Number);
  return ((y2 ?? 0) - (y1 ?? 0)) * 12 + ((m2 ?? 0) - (m1 ?? 0));
}

export function formatDateTR(iso: ISODate): string {
  const { y, m, d } = parseISO(iso);
  return `${d} ${TR_MONTHS[m - 1]} ${y}`;
}

export function formatMonthTR(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return `${TR_MONTHS[(m ?? 1) - 1]} ${y}`;
}

export function dayLabelTR(iso: ISODate, today: ISODate): string {
  if (iso === today) return 'Bugün';
  if (iso === addDaysISO(today, -1)) return 'Dün';
  if (iso === addDaysISO(today, 1)) return 'Yarın';
  const { m, d } = parseISO(iso);
  return `${d} ${TR_MONTHS[m - 1]}`;
}
