import {
  combineBinanceCrossKlines,
  computeHistoryStats,
  parseBinanceKlines,
  parseFrankfurterTimeSeries,
  type MarketHistoryPoint,
  type MarketHistorySeries,
  type MarketRange,
} from '@/domain/marketHistory';
import type { AssetKey } from '@/domain/types';

export const HISTORY_CACHE_TTL_MS = 5 * 60 * 1000;
const BINANCE_KLINES_URL = 'https://api.binance.com/api/v3/klines';
const TROY_OUNCE_GRAMS = 31.1034768;

const cache = new Map<string, { data: MarketHistorySeries; savedAtMs: number }>();

export function clearMarketHistoryCache(): void {
  cache.clear();
}

function isoDaysAgo(days: number): string {
  const dt = new Date(Date.now() - days * 86_400_000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function fetchJson(url: string, timeoutMs: number = 8000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function binanceParamsForRange(range: MarketRange): { interval: string; limit: number } {
  switch (range) {
    case '24H':
      return { interval: '1h', limit: 24 };
    case '1W':
      return { interval: '4h', limit: 42 };
    case '1M':
      return { interval: '1d', limit: 30 };
    case '3M':
      return { interval: '1d', limit: 90 };
    case '1Y':
      return { interval: '1w', limit: 52 };
  }
}

function frankfurterDaysForRange(range: MarketRange): number {
  switch (range) {
    case '24H':
      return 7;
    case '1W':
      return 10;
    case '1M':
      return 35;
    case '3M':
      return 95;
    case '1Y':
      return 365;
  }
}

function isGoldAsset(assetKey: AssetKey): boolean {
  return (
    assetKey === 'gramGold' ||
    assetKey === 'quarterGold' ||
    assetKey === 'halfGold' ||
    assetKey === 'fullGold'
  );
}

export async function fetchMarketHistory(
  assetKey: AssetKey,
  range: MarketRange,
  anchorPriceMinor?: number,
  force: boolean = false,
): Promise<MarketHistorySeries> {
  const key = `${assetKey}:${range}`;
  if (!force) {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.savedAtMs < HISTORY_CACHE_TTL_MS) {
      return hit.data;
    }
  }

  const { interval, limit } = binanceParamsForRange(range);
  let points: MarketHistoryPoint[] = [];
  let sourceLabel = '';

  if (isGoldAsset(assetKey)) {
    const raw = await fetchJson(
      `${BINANCE_KLINES_URL}?symbol=PAXGTRY&interval=${interval}&limit=${limit}`,
    );
    points = parseBinanceKlines(raw, TROY_OUNCE_GRAMS, anchorPriceMinor);
    sourceLabel = 'Binance PAXG/TRY · Kapalıçarşı ölçekli';
  } else if (assetKey === 'usd') {
    try {
      const raw = await fetchJson(
        `${BINANCE_KLINES_URL}?symbol=USDTTRY&interval=${interval}&limit=${limit}`,
      );
      points = parseBinanceKlines(raw, 1, anchorPriceMinor);
      sourceLabel = 'Binance USDT/TRY';
    } catch {
      points = [];
    }
    if (points.length < 2 && range !== '24H' && range !== '1W') {
      const startIso = isoDaysAgo(frankfurterDaysForRange(range));
      const endIso = isoDaysAgo(0);
      const raw = await fetchJson(
        `https://api.frankfurter.app/${startIso}..${endIso}?from=USD&to=TRY`,
      );
      points = parseFrankfurterTimeSeries(raw, anchorPriceMinor);
      sourceLabel = 'ECB Frankfurter';
    }
  } else {
    // eur
    try {
      const [eurRaw, tryRaw] = await Promise.all([
        fetchJson(`${BINANCE_KLINES_URL}?symbol=EURUSDT&interval=${interval}&limit=${limit}`),
        fetchJson(`${BINANCE_KLINES_URL}?symbol=USDTTRY&interval=${interval}&limit=${limit}`),
      ]);
      points = combineBinanceCrossKlines(eurRaw, tryRaw, anchorPriceMinor);
      sourceLabel = 'Binance EUR/USDT × TRY';
    } catch {
      points = [];
    }
    if (points.length < 2 && range !== '24H' && range !== '1W') {
      const startIso = isoDaysAgo(frankfurterDaysForRange(range));
      const endIso = isoDaysAgo(0);
      const raw = await fetchJson(
        `https://api.frankfurter.app/${startIso}..${endIso}?from=EUR&to=TRY`,
      );
      points = parseFrankfurterTimeSeries(raw, anchorPriceMinor);
      sourceLabel = 'ECB Frankfurter';
    }
  }

  if (points.length === 0) {
    throw new Error('Geçmiş piyasa verisi alınamadı.');
  }

  const series: MarketHistorySeries = {
    assetKey,
    range,
    points,
    stats: computeHistoryStats(points),
    sourceLabel,
    fetchedAt: new Date().toISOString(),
  };
  cache.set(key, { data: series, savedAtMs: Date.now() });
  return series;
}
