import { lotTotalMinor } from './engine';
import type { AssetKey, AssetLot } from './types';

export type AssetLotFilter = 'all' | 'buy' | 'sell';
export type AssetLotSort = 'newest' | 'oldest' | 'price_asc' | 'price_desc';

export interface AssetLotDetail {
  lot: AssetLot;
  totalMinor: number;
  currentValueMinor: number;
  pnlMinor: number;
  pnlPercent: number;
  unitDiffMinor: number;
  avgCostAtSaleMinor?: number;
  realizedPnlMinor?: number;
}

export interface AssetDetailSummary {
  assetKey: AssetKey;
  quantity: number;
  costBasisMinor: number;
  avgCostMinor: number;
  livePriceMinor: number;
  marketValueMinor: number;
  unrealizedPnlMinor: number;
  unrealizedPnlPct: number;
  realizedPnlMinor: number;
  totalBuyCount: number;
  totalSellCount: number;
  totalBoughtQty: number;
  totalSoldQty: number;
  minBuyUnitPriceMinor: number | null;
  maxBuyUnitPriceMinor: number | null;
  lots: AssetLotDetail[];
}

const EPS = 1e-9;

function compareLotsAsc(a: AssetLot, b: AssetLot): number {
  return a.occurredOn === b.occurredOn
    ? a.createdAt.localeCompare(b.createdAt)
    : a.occurredOn.localeCompare(b.occurredOn);
}

function compareLotDetailsDesc(a: AssetLotDetail, b: AssetLotDetail): number {
  return b.lot.occurredOn === a.lot.occurredOn
    ? b.lot.createdAt.localeCompare(a.lot.createdAt)
    : b.lot.occurredOn.localeCompare(a.lot.occurredOn);
}

/**
 * Tek bir altın/döviz varlığı için ağırlıklı ortalama maliyet (WAC) ve lot bazlı
 * gerçekleşmiş/gerçekleşmemiş kâr-zarar dökümünü üretir.
 */
export function buildAssetDetail(
  assetKey: AssetKey,
  lots: readonly AssetLot[],
  livePriceMinor: number,
): AssetDetailSummary {
  const assetLots = lots.filter((l) => l.assetKey === assetKey).sort(compareLotsAsc);

  let quantity = 0;
  let costBasisMinor = 0;
  let realizedPnlMinor = 0;
  let totalBuyCount = 0;
  let totalSellCount = 0;
  let totalBoughtQty = 0;
  let totalSoldQty = 0;
  let minBuyUnitPriceMinor: number | null = null;
  let maxBuyUnitPriceMinor: number | null = null;

  const details: AssetLotDetail[] = [];

  for (const lot of assetLots) {
    const totalMinor = lotTotalMinor(lot);

    if (lot.side === 'buy') {
      quantity += lot.quantity;
      costBasisMinor += totalMinor;
      totalBuyCount += 1;
      totalBoughtQty += lot.quantity;

      minBuyUnitPriceMinor =
        minBuyUnitPriceMinor === null ? lot.unitPriceMinor : Math.min(minBuyUnitPriceMinor, lot.unitPriceMinor);
      maxBuyUnitPriceMinor =
        maxBuyUnitPriceMinor === null ? lot.unitPriceMinor : Math.max(maxBuyUnitPriceMinor, lot.unitPriceMinor);

      const currentValueMinor = Math.round(lot.quantity * livePriceMinor);
      const pnlMinor = currentValueMinor - totalMinor;
      const pnlPercent = totalMinor > 0 ? (pnlMinor / totalMinor) * 100 : 0;
      const unitDiffMinor = livePriceMinor - lot.unitPriceMinor;

      details.push({
        lot,
        totalMinor,
        currentValueMinor,
        pnlMinor,
        pnlPercent,
        unitDiffMinor,
      });
    } else {
      totalSellCount += 1;
      const sellQty = Math.min(lot.quantity, quantity);
      totalSoldQty += lot.quantity;

      const avg = quantity > EPS ? costBasisMinor / quantity : 0;
      const avgCostAtSaleMinor = Math.round(avg);
      let lotRealizedPnlMinor = 0;
      let costRemoved = 0;

      if (sellQty > EPS) {
        costRemoved = Math.round(avg * sellQty);
        const proceeds = Math.round(sellQty * lot.unitPriceMinor);
        lotRealizedPnlMinor = proceeds - costRemoved;
        realizedPnlMinor += lotRealizedPnlMinor;
        costBasisMinor -= costRemoved;
        quantity -= sellQty;
      }

      if (quantity < EPS) {
        quantity = 0;
        costBasisMinor = 0;
      }

      const pnlPercent = costRemoved > 0 ? (lotRealizedPnlMinor / costRemoved) * 100 : 0;
      const unitDiffMinor = avgCostAtSaleMinor > 0 ? lot.unitPriceMinor - avgCostAtSaleMinor : 0;

      details.push({
        lot,
        totalMinor,
        currentValueMinor: 0,
        pnlMinor: lotRealizedPnlMinor,
        pnlPercent,
        unitDiffMinor,
        avgCostAtSaleMinor,
        realizedPnlMinor: lotRealizedPnlMinor,
      });
    }
  }

  const avgCostMinor = quantity > EPS ? Math.round(costBasisMinor / quantity) : 0;
  const marketValueMinor = Math.round(quantity * livePriceMinor);
  const unrealizedPnlMinor = marketValueMinor - costBasisMinor;
  const unrealizedPnlPct = costBasisMinor > 0 ? (unrealizedPnlMinor / costBasisMinor) * 100 : 0;

  return {
    assetKey,
    quantity,
    costBasisMinor,
    avgCostMinor,
    livePriceMinor,
    marketValueMinor,
    unrealizedPnlMinor,
    unrealizedPnlPct,
    realizedPnlMinor,
    totalBuyCount,
    totalSellCount,
    totalBoughtQty,
    totalSoldQty,
    minBuyUnitPriceMinor,
    maxBuyUnitPriceMinor,
    lots: details.sort(compareLotDetailsDesc),
  };
}

export function filterAndSortAssetLots(
  lots: readonly AssetLotDetail[],
  filter: AssetLotFilter,
  sort: AssetLotSort,
): AssetLotDetail[] {
  const filtered = filter === 'all' ? [...lots] : lots.filter((d) => d.lot.side === filter);

  return filtered.sort((a, b) => {
    if (sort === 'oldest') {
      return a.lot.occurredOn === b.lot.occurredOn
        ? a.lot.createdAt.localeCompare(b.lot.createdAt)
        : a.lot.occurredOn.localeCompare(b.lot.occurredOn);
    }
    if (sort === 'price_asc') {
      return a.lot.unitPriceMinor !== b.lot.unitPriceMinor
        ? a.lot.unitPriceMinor - b.lot.unitPriceMinor
        : compareLotDetailsDesc(a, b);
    }
    if (sort === 'price_desc') {
      return a.lot.unitPriceMinor !== b.lot.unitPriceMinor
        ? b.lot.unitPriceMinor - a.lot.unitPriceMinor
        : compareLotDetailsDesc(a, b);
    }
    return compareLotDetailsDesc(a, b);
  });
}
