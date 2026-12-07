import type { Currency } from './types';

export const CURRENCY_SYMBOL: Record<Currency, string> = {
  TRY: '₺',
  USD: '$',
  EUR: '€',
};

/** "12,50" → 1250 (kuruş). Geçersizse 0. */
export function parseAmountToMinor(input: string): number {
  const cleaned = input.replace(/\s/g, '').replace(/\./g, '').replace(',', '.');
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100);
}

export function toMinor(n: number): number {
  return Math.round(n * 100);
}

export function fromMinor(minor: number): number {
  return minor / 100;
}

function groupThousands(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export interface FormatMoneyOptions {
  currency?: Currency;
  /** Kuruşları göster (varsayılan: true) */
  decimals?: boolean;
  /** + işaretini göster */
  signed?: boolean;
  hidden?: boolean;
}

export function formatMoney(minor: number, opts: FormatMoneyOptions = {}): string {
  const { currency = 'TRY', decimals = true, signed = false, hidden = false } = opts;
  const symbol = CURRENCY_SYMBOL[currency];
  if (hidden) return `${symbol}••••••`;

  const negative = minor < 0;
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  const body = decimals ? `${groupThousands(String(whole))},${frac}` : groupThousands(String(Math.round(abs / 100)));
  const sign = negative ? '-' : signed && minor > 0 ? '+' : '';
  return `${sign}${symbol}${body}`;
}

export function formatQuantity(q: number): string {
  const rounded = Math.round(q * 1000) / 1000;
  return String(rounded).replace('.', ',');
}

export function formatPercent(p: number, signed = true): string {
  const rounded = Math.round(p * 10) / 10;
  const sign = signed && rounded > 0 ? '+' : '';
  return `${sign}${String(rounded).replace('.', ',')}%`;
}
