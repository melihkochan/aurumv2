import type { Currency } from './types';

export const CURRENCY_SYMBOL: Record<Currency, string> = {
  TRY: '₺',
  USD: '$',
  EUR: '€',
};

/**
 * "12,50" veya mobil klavyeden "12.50" → 1250 (kuruş).
 * Türkçe binlik ayırıcı ("1.250", "1.250,50") ile ondalık noktayı ayırt eder. Geçersizse 0.
 */
export function parseAmountToMinor(input: string): number {
  let cleaned = input.replace(/[\s₺$€]/g, '');
  if (!cleaned) return 0;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    cleaned = cleaned.replace(',', '.');
  } else if (hasDot) {
    // Tek nokta ve 1-2 ondalık basamak varsa ("125.50", "51.5") ondalık kabul et,
    // aksi halde Türkçe binlik ayırıcı ("1.250", "12.500.000") olarak kaldır.
    const singleDecimalDot = /^\d+\.\d{1,2}$/.test(cleaned);
    if (!singleDecimalDot) {
      cleaned = cleaned.replace(/\./g, '');
    }
  }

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
