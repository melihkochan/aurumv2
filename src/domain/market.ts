import type { AssetKey, PriceMap } from './types';

export interface AssetMeta {
  key: AssetKey;
  name: string;
  short: string;
  group: 'gold' | 'currency';
  unit: string;
  detail: string;
}

export const ASSETS: Record<AssetKey, AssetMeta> = {
  gramGold: { key: 'gramGold', name: 'Gram Altın', short: 'Gram', group: 'gold', unit: 'gr', detail: '24 ayar' },
  quarterGold: { key: 'quarterGold', name: 'Çeyrek Altın', short: 'Çeyrek', group: 'gold', unit: 'adet', detail: '22 ayar · 1,75 gr' },
  halfGold: { key: 'halfGold', name: 'Yarım Altın', short: 'Yarım', group: 'gold', unit: 'adet', detail: '22 ayar · 3,5 gr' },
  fullGold: { key: 'fullGold', name: 'Tam Altın', short: 'Tam', group: 'gold', unit: 'adet', detail: '22 ayar · 7 gr' },
  usd: { key: 'usd', name: 'Amerikan Doları', short: 'USD', group: 'currency', unit: '$', detail: 'USD/TRY' },
  eur: { key: 'eur', name: 'Euro', short: 'EUR', group: 'currency', unit: '€', detail: 'EUR/TRY' },
};

export const ASSET_ORDER: AssetKey[] = ['gramGold', 'quarterGold', 'halfGold', 'fullGold', 'usd', 'eur'];

/**
 * Örnek fiyatlar (TRY kuruş / birim). Canlı fiyat sağlayıcısı bağlanana kadar kullanılır.
 */
export const SAMPLE_PRICES: PriceMap = {
  gramGold: 510_000,
  quarterGold: 842_000,
  halfGold: 1_684_000,
  fullGold: 3_368_000,
  usd: 4_267,
  eur: 4_723,
};

export type PriceSource = 'sample' | 'live';
export type PriceChangeMap = Partial<Record<AssetKey, number>>;

export interface ParsedMarketSnapshot {
  prices: PriceMap;
  buying: PriceMap;
  changes: PriceChangeMap;
  source: PriceSource;
  providerName: string;
  updatedAt: string;
}

export interface PriceProvider {
  fetchPrices(): Promise<PriceMap>;
}

function parseLocaleNumber(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) && val > 0 ? val : null;
  }
  if (typeof val === 'string') {
    let cleaned = val.replace(/[%$\u20BA\u20AC\s]/g, '').trim();
    if (!cleaned) return null;
    // Handle Turkish "6.176,81" or US "6,176.81" or plain "51.0136"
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
    }
    const n = Number(cleaned);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  return null;
}

function parseChangePercent(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? Math.round(val * 100) / 100 : null;
  }
  if (typeof val === 'string') {
    let cleaned = val.replace(/[%\s]/g, '').trim();
    if (!cleaned) return null;
    cleaned = cleaned.replace(',', '.');
    const n = Number(cleaned);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
  }
  return null;
}

function toKurus(tryValue: number | null): number | undefined {
  if (tryValue == null || !Number.isFinite(tryValue) || tryValue <= 0) return undefined;
  return Math.round(tryValue * 100);
}

const TRUNCGIL_KEY_MAP: Record<AssetKey, string[]> = {
  gramGold: ['GRA', 'gram-altin', 'GRAMALTIN'],
  quarterGold: ['CEYREKALTIN', 'ceyrek-altin'],
  halfGold: ['YARIMALTIN', 'yarim-altin'],
  fullGold: ['TAMALTIN', 'tam-altin', 'CUMHURIYETALTINI'],
  usd: ['USD'],
  eur: ['EUR'],
};

/**
 * Trunçgil Finance API (`https://finance.truncgil.com/api/today.json`) v4 + legacy payload parser.
 * All returned monetary values are integer kuruş (1 TRY = 100 kuruş).
 */
export function parseTruncgilResponse(raw: unknown, nowIso: string = new Date().toISOString()): ParsedMarketSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const ratesObj =
    obj.Rates && typeof obj.Rates === 'object' ? (obj.Rates as Record<string, unknown>) : obj;

  const prices: PriceMap = {};
  const buying: PriceMap = {};
  const changes: PriceChangeMap = {};

  for (const assetKey of ASSET_ORDER) {
    const aliases = TRUNCGIL_KEY_MAP[assetKey];
    let entry: Record<string, unknown> | null = null;
    for (const k of aliases) {
      const candidate = ratesObj[k];
      if (candidate && typeof candidate === 'object') {
        entry = candidate as Record<string, unknown>;
        break;
      }
    }
    if (!entry) continue;

    const sellingKurus = toKurus(parseLocaleNumber(entry.Selling ?? entry.Satış ?? entry.Satis));
    const buyingKurus = toKurus(parseLocaleNumber(entry.Buying ?? entry.Alış ?? entry.Alis));
    const changePct = parseChangePercent(entry.Change ?? entry.Değişim ?? entry.Degisim);

    if (sellingKurus !== undefined) {
      prices[assetKey] = sellingKurus;
    } else if (buyingKurus !== undefined) {
      prices[assetKey] = buyingKurus;
    }
    if (buyingKurus !== undefined) buying[assetKey] = buyingKurus;
    if (changePct !== null) changes[assetKey] = changePct;
  }

  if (Object.keys(prices).length === 0) return null;

  let updatedAt = nowIso;
  const meta = obj.Meta_Data && typeof obj.Meta_Data === 'object' ? (obj.Meta_Data as Record<string, unknown>) : null;
  const rawDate = (meta?.Update_Date ?? obj.Update_Date) as unknown;
  if (typeof rawDate === 'string' && rawDate.trim()) {
    const normalized = rawDate.trim().includes('T') ? rawDate.trim() : `${rawDate.trim().replace(' ', 'T')}+03:00`;
    const parsed = new Date(normalized);
    if (!Number.isNaN(parsed.getTime())) {
      updatedAt = parsed.toISOString();
    }
  }

  return {
    prices,
    buying,
    changes,
    source: 'live',
    providerName: 'Trunçgil',
    updatedAt,
  };
}

/**
 * Frankfurter ECB FX fallback (`https://api.frankfurter.app/latest?from=TRY&to=USD,EUR`).
 * Returns integer kuruş for USD/EUR (TRY per 1 USD / 1 EUR).
 */
export function parseFrankfurterFallback(
  raw: unknown,
  existingPrices: PriceMap = {},
  nowIso: string = new Date().toISOString(),
): ParsedMarketSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rates = obj.rates;
  if (!rates || typeof rates !== 'object') return null;
  const r = rates as Record<string, unknown>;

  const usdPerTry = typeof r.USD === 'number' && r.USD > 0 ? r.USD : null;
  const eurPerTry = typeof r.EUR === 'number' && r.EUR > 0 ? r.EUR : null;
  if (!usdPerTry && !eurPerTry) return null;

  const prices: PriceMap = { ...existingPrices };
  if (usdPerTry) prices.usd = Math.round((1 / usdPerTry) * 100);
  if (eurPerTry) prices.eur = Math.round((1 / eurPerTry) * 100);

  return {
    prices,
    buying: {},
    changes: {},
    source: 'live',
    providerName: 'Frankfurter (FX)',
    updatedAt: nowIso,
  };
}
