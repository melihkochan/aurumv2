import type { AssetKey } from './types';

export type MarketRange = '24H' | '1W' | '1M' | '3M' | '1Y';

export const MARKET_RANGES: Array<{ key: MarketRange; label: string; title: string }> = [
  { key: '24H', label: '24S', title: 'Son 24 saat' },
  { key: '1W', label: '1H', title: 'Son 1 hafta' },
  { key: '1M', label: '1A', title: 'Son 1 ay' },
  { key: '3M', label: '3A', title: 'Son 3 ay' },
  { key: '1Y', label: '1Y', title: 'Son 1 yıl' },
];

export interface MarketHistoryPoint {
  ts: number;
  closeMinor: number;
  highMinor: number;
  lowMinor: number;
}

export interface MarketHistoryStats {
  firstMinor: number;
  lastMinor: number;
  highMinor: number;
  lowMinor: number;
  changeMinor: number;
  changePct: number;
}

export interface MarketHistorySeries {
  assetKey: AssetKey;
  range: MarketRange;
  points: MarketHistoryPoint[];
  stats: MarketHistoryStats;
  sourceLabel: string;
  fetchedAt: string;
}

export function computeHistoryStats(points: MarketHistoryPoint[]): MarketHistoryStats {
  if (points.length === 0) {
    return { firstMinor: 0, lastMinor: 0, highMinor: 0, lowMinor: 0, changeMinor: 0, changePct: 0 };
  }
  const firstMinor = points[0]!.closeMinor;
  const lastMinor = points[points.length - 1]!.closeMinor;
  let highMinor = points[0]!.highMinor;
  let lowMinor = points[0]!.lowMinor;
  for (const pt of points) {
    if (pt.highMinor > highMinor) highMinor = pt.highMinor;
    if (pt.lowMinor < lowMinor) lowMinor = pt.lowMinor;
  }
  const changeMinor = lastMinor - firstMinor;
  const changePct =
    firstMinor > 0 ? Math.round(((lastMinor - firstMinor) / firstMinor) * 10000) / 100 : 0;
  return { firstMinor, lastMinor, highMinor, lowMinor, changeMinor, changePct };
}

export function rescaleSeriesToAnchor(
  points: MarketHistoryPoint[],
  anchorMinor?: number,
): MarketHistoryPoint[] {
  if (points.length === 0 || !anchorMinor || !Number.isFinite(anchorMinor) || anchorMinor <= 0) {
    return points;
  }
  const lastClose = points[points.length - 1]!.closeMinor;
  if (lastClose <= 0) return points;

  const factor = anchorMinor / lastClose;
  return points.map((pt, idx) => {
    const closeMinor = idx === points.length - 1 ? Math.round(anchorMinor) : Math.max(1, Math.round(pt.closeMinor * factor));
    const highMinor = Math.max(closeMinor, Math.round(pt.highMinor * factor));
    const lowMinor = Math.max(1, Math.min(closeMinor, Math.round(pt.lowMinor * factor)));
    return { ts: pt.ts, closeMinor, highMinor, lowMinor };
  });
}

function toMinorScaled(rawVal: unknown, divisor: number): number | null {
  const n = typeof rawVal === 'number' ? rawVal : typeof rawVal === 'string' ? Number(rawVal) : NaN;
  if (!Number.isFinite(n) || n <= 0 || divisor <= 0) return null;
  const minor = Math.round((n / divisor) * 100);
  return minor > 0 ? minor : null;
}

/**
 * Parses Binance `/api/v3/klines` rows (`[openTime, open, high, low, close, ...]`) into sorted integer kuruş points.
 */
export function parseBinanceKlines(
  raw: unknown,
  divisor: number = 1,
  anchorMinor?: number,
): MarketHistoryPoint[] {
  if (!Array.isArray(raw)) return [];
  const points: MarketHistoryPoint[] = [];

  for (const row of raw) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const ts = Number(row[0]);
    const highMinor = toMinorScaled(row[2], divisor);
    const lowMinor = toMinorScaled(row[3], divisor);
    const closeMinor = toMinorScaled(row[4], divisor);
    if (!Number.isFinite(ts) || ts <= 0 || closeMinor === null) continue;
    points.push({
      ts,
      closeMinor,
      highMinor: highMinor ?? closeMinor,
      lowMinor: lowMinor ?? closeMinor,
    });
  }

  points.sort((a, b) => a.ts - b.ts);
  return rescaleSeriesToAnchor(points, anchorMinor);
}

/**
 * Multiplies two Binance kline series aligned by `openTime` (e.g. `EURUSDT` * `USDTTRY`) into integer kuruş points.
 */
export function combineBinanceCrossKlines(
  baseRaw: unknown,
  quoteRaw: unknown,
  anchorMinor?: number,
): MarketHistoryPoint[] {
  if (!Array.isArray(baseRaw) || !Array.isArray(quoteRaw)) return [];

  const quoteMap = new Map<number, { high: number; low: number; close: number }>();
  for (const row of quoteRaw) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const ts = Number(row[0]);
    const high = Number(row[2]);
    const low = Number(row[3]);
    const close = Number(row[4]);
    if (!Number.isFinite(ts) || ts <= 0 || !Number.isFinite(close) || close <= 0) continue;
    quoteMap.set(ts, {
      high: Number.isFinite(high) && high > 0 ? high : close,
      low: Number.isFinite(low) && low > 0 ? low : close,
      close,
    });
  }

  const points: MarketHistoryPoint[] = [];
  for (const row of baseRaw) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const ts = Number(row[0]);
    const bHigh = Number(row[2]);
    const bLow = Number(row[3]);
    const bClose = Number(row[4]);
    const q = quoteMap.get(ts);
    if (!q || !Number.isFinite(ts) || ts <= 0 || !Number.isFinite(bClose) || bClose <= 0) continue;

    const closeMinor = Math.round(bClose * q.close * 100);
    const highMinor = Math.max(closeMinor, Math.round((Number.isFinite(bHigh) && bHigh > 0 ? bHigh : bClose) * q.high * 100));
    const lowMinor = Math.max(1, Math.min(closeMinor, Math.round((Number.isFinite(bLow) && bLow > 0 ? bLow : bClose) * q.low * 100)));
    if (closeMinor > 0) {
      points.push({ ts, closeMinor, highMinor, lowMinor });
    }
  }

  points.sort((a, b) => a.ts - b.ts);
  return rescaleSeriesToAnchor(points, anchorMinor);
}

/**
 * Parses Frankfurter ECB time-series payload (`{ rates: { 'YYYY-MM-DD': { TRY: number } } }`) into chronological kuruş points.
 */
export function parseFrankfurterTimeSeries(
  raw: unknown,
  anchorMinor?: number,
): MarketHistoryPoint[] {
  if (!raw || typeof raw !== 'object') return [];
  const obj = raw as Record<string, unknown>;
  const rates = obj.rates;
  if (!rates || typeof rates !== 'object') return [];

  const entries = Object.entries(rates as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
  const points: MarketHistoryPoint[] = [];

  for (const [dateStr, val] of entries) {
    if (!val || typeof val !== 'object') continue;
    const tryRate = (val as Record<string, unknown>).TRY;
    if (typeof tryRate !== 'number' || !Number.isFinite(tryRate) || tryRate <= 0) continue;
    const ts = Date.parse(`${dateStr}T15:00:00Z`);
    if (!Number.isFinite(ts)) continue;
    const minor = Math.round(tryRate * 100);
    points.push({ ts, closeMinor: minor, highMinor: minor, lowMinor: minor });
  }

  if (points.length === 0) return [];

  if (anchorMinor && Number.isFinite(anchorMinor) && anchorMinor > 0) {
    const roundedAnchor = Math.round(anchorMinor);
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const lastDatePrefix = new Date(points[points.length - 1]!.ts).toISOString().slice(0, 10);
    if (lastDatePrefix < todayPrefix) {
      points.push({
        ts: Date.now(),
        closeMinor: roundedAnchor,
        highMinor: roundedAnchor,
        lowMinor: roundedAnchor,
      });
    } else {
      const lastPt = points[points.length - 1]!;
      points[points.length - 1] = {
        ...lastPt,
        closeMinor: roundedAnchor,
        highMinor: Math.max(lastPt.highMinor, roundedAnchor),
        lowMinor: Math.min(lastPt.lowMinor, roundedAnchor),
      };
    }
  }

  return points;
}
