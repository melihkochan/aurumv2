import { create } from 'zustand';
import {
  parseFrankfurterFallback,
  parseTruncgilResponse,
  type ParsedMarketSnapshot,
} from '@/domain/market';
import type { PriceMap } from '@/domain/types';
import { aurumStore } from '@/store/useAurum';

export const TRUNCGIL_TODAY_URL = 'https://finance.truncgil.com/api/today.json';
export const FRANKFURTER_FX_URL = 'https://api.frankfurter.app/latest?from=TRY&to=USD,EUR';
export const MARKET_CACHE_TTL_MS = 10 * 60 * 1000;

let checkingPriceAlerts = false;

async function fetchJsonWithTimeout(url: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLiveMarketSnapshot(
  existingPrices: PriceMap = {},
  timeoutMs: number = 8000,
): Promise<ParsedMarketSnapshot> {
  try {
    const raw = await fetchJsonWithTimeout(TRUNCGIL_TODAY_URL, timeoutMs);
    const parsed = parseTruncgilResponse(raw);
    if (parsed) return parsed;
  } catch {
    // Primary provider unreachable; fall back to ECB USD/EUR rates.
  }

  try {
    const rawFx = await fetchJsonWithTimeout(FRANKFURTER_FX_URL, timeoutMs);
    const parsedFx = parseFrankfurterFallback(rawFx, existingPrices);
    if (parsedFx) return parsedFx;
  } catch {
    // Fallback provider unreachable as well.
  }

  throw new Error('Canlı piyasa verileri şu an alınamıyor.');
}

interface MarketSyncState {
  loading: boolean;
  error: string | null;
  providerName: string | null;
  lastAttemptAt: string | null;
  refresh: (force?: boolean) => Promise<boolean>;
}

export const useMarketSync = create<MarketSyncState>((set, get) => ({
  loading: false,
  error: null,
  providerName: null,
  lastAttemptAt: null,

  refresh: async (force = false) => {
    if (get().loading) return false;

    const current = aurumStore.getState();
    if (!force && current.priceSource === 'live' && current.pricesUpdatedAt) {
      const updatedMs = Date.parse(current.pricesUpdatedAt);
      if (Number.isFinite(updatedMs) && Date.now() - updatedMs < MARKET_CACHE_TTL_MS) {
        return true;
      }
    }

    set({ loading: true, error: null, lastAttemptAt: new Date().toISOString() });
    try {
      const snapshot = await fetchLiveMarketSnapshot(current.prices);
      const mergedPrices: PriceMap = {
        ...current.prices,
        ...snapshot.prices,
      };
      aurumStore.getState().setPrices(mergedPrices, {
        source: snapshot.source,
        buying: snapshot.buying,
        changes: snapshot.changes,
        updatedAt: snapshot.updatedAt,
      });
      set({
        loading: false,
        error: null,
        providerName: snapshot.providerName,
      });

      // Arka planda kayıtlı Altın / Döviz fiyat alarmlarını kontrol et
      if (!checkingPriceAlerts) {
        checkingPriceAlerts = true;
        void (async () => {
          try {
            const { getSupabaseClient } = await import('@/lib/supabase/client');
            const sb = getSupabaseClient();
            const { data: userRes } = sb ? await sb.auth.getUser() : { data: { user: null } };
            const uid = userRes.user?.id;
            if (!uid) return;
            const { evaluateTriggeredPriceAlerts } = await import('@/domain/priceAlerts');
            const { fetchPriceAlerts, markPriceAlertTriggered, presentInstantNotification, dispatchPushEvent } =
              await import('@/lib/pushNotifications');
            const res = await fetchPriceAlerts(uid);
            if (!res.supported || res.alerts.length === 0) return;
            const hits = evaluateTriggeredPriceAlerts(res.alerts, mergedPrices);
            for (const h of hits) {
              await markPriceAlertTriggered(uid, h.alert.id);
              const dispatched = await dispatchPushEvent({
                scope: 'self',
                category: 'price_alert',
                title: h.title,
                body: h.body,
                route: '/bildirimler',
              });
              if (!dispatched) {
                await presentInstantNotification({ title: h.title, body: h.body, route: '/bildirimler' });
              }
            }
          } catch {
            // yoksay
          } finally {
            checkingPriceAlerts = false;
          }
        })();
      }

      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Canlı piyasa verisi alınamadı.';
      set({
        loading: false,
        error: message,
      });
      return false;
    }
  },
}));
