import { ASSETS } from './market';
import { formatMoney } from './money';
import type { AssetKey, PriceMap } from './types';

export type PriceAlertDirection = 'above' | 'below';

export interface PriceAlert {
  id: string;
  assetKey: AssetKey;
  direction: PriceAlertDirection;
  targetPriceMinor: number;
  active: boolean;
  triggeredAt?: string;
  note?: string;
  createdAt: string;
}

export interface NotificationEvent {
  id: string;
  category: string;
  title: string;
  body: string;
  route?: string;
  readAt?: string;
  createdAt: string;
}

export interface TriggeredPriceAlert {
  alert: PriceAlert;
  currentPriceMinor: number;
  title: string;
  body: string;
}

export function evaluateTriggeredPriceAlerts(
  alerts: readonly PriceAlert[],
  prices: PriceMap,
): TriggeredPriceAlert[] {
  const out: TriggeredPriceAlert[] = [];

  for (const alert of alerts) {
    if (!alert.active || alert.triggeredAt) continue;
    const current = prices[alert.assetKey];
    if (typeof current !== 'number' || current <= 0) continue;

    const hit =
      alert.direction === 'above'
        ? current >= alert.targetPriceMinor
        : current <= alert.targetPriceMinor;

    if (!hit) continue;

    const meta = ASSETS[alert.assetKey];
    const assetName = meta?.name ?? alert.assetKey;
    const verb = alert.direction === 'above' ? 'hedef üstüne çıktı' : 'hedef altına indi';
    const currentStr = formatMoney(current, { decimals: false });
    const targetStr = formatMoney(alert.targetPriceMinor, { decimals: false });

    out.push({
      alert,
      currentPriceMinor: current,
      title: `${assetName} ${verb}!`,
      body: `Güncel fiyat ${currentStr} (Hedef: ${targetStr})${alert.note ? ` · ${alert.note}` : ''}`,
    });
  }

  return out;
}
