import { describe, expect, it } from 'vitest';
import { buildAssetDetail, filterAndSortAssetLots } from '../assetDetail';
import { computeHoldings, valueHoldings } from '../engine';
import type { AssetLot } from '../types';

const makeLot = (overrides: Partial<AssetLot> & Pick<AssetLot, 'id' | 'quantity' | 'unitPriceMinor' | 'occurredOn'>): AssetLot => ({
  assetKey: 'quarterGold',
  side: 'buy',
  createdAt: `${overrides.occurredOn}T10:00:00.000Z`,
  ...overrides,
});

describe('buildAssetDetail & filterAndSortAssetLots', () => {
  it('computes per-lot P/L and min/max/avg prices across 3 separate quarterGold buys', () => {
    const lots: AssetLot[] = [
      makeLot({ id: 'l1', quantity: 1, unitPriceMinor: 800_000, occurredOn: '2026-09-10' }),
      makeLot({ id: 'l2', quantity: 1, unitPriceMinor: 830_000, occurredOn: '2026-10-15' }),
      makeLot({ id: 'l3', quantity: 1, unitPriceMinor: 860_000, occurredOn: '2026-11-20' }),
    ];
    const livePrice = 850_000;
    const summary = buildAssetDetail('quarterGold', lots, livePrice);

    expect(summary.quantity).toBe(3);
    expect(summary.costBasisMinor).toBe(2_490_000);
    expect(summary.avgCostMinor).toBe(830_000);
    expect(summary.marketValueMinor).toBe(2_550_000);
    expect(summary.unrealizedPnlMinor).toBe(60_000);
    expect(summary.minBuyUnitPriceMinor).toBe(800_000);
    expect(summary.maxBuyUnitPriceMinor).toBe(860_000);
    expect(summary.totalBuyCount).toBe(3);
    expect(summary.totalSellCount).toBe(0);

    // Default sorted newest-first
    expect(summary.lots.map((d) => d.lot.id)).toEqual(['l3', 'l2', 'l1']);

    // Per-lot P/L values: l3 (-10k), l2 (+20k), l1 (+50k)
    expect(summary.lots.map((d) => d.pnlMinor)).toEqual([-10_000, 20_000, 50_000]);
    const sumLotPnl = summary.lots.reduce((s, d) => s + d.pnlMinor, 0);
    expect(Math.abs(sumLotPnl - summary.unrealizedPnlMinor)).toBeLessThanOrEqual(1);
  });

  it('replays partial sells identically to computeHoldings and valueHoldings', () => {
    const lots: AssetLot[] = [
      makeLot({ id: 'b1', quantity: 2, unitPriceMinor: 800_000, occurredOn: '2026-08-01' }),
      makeLot({ id: 'b2', quantity: 2, unitPriceMinor: 900_000, occurredOn: '2026-09-01' }),
      makeLot({ id: 's1', side: 'sell', quantity: 1, unitPriceMinor: 920_000, occurredOn: '2026-10-01' }),
      makeLot({ id: 'other', assetKey: 'usd', quantity: 100, unitPriceMinor: 3_500, occurredOn: '2026-10-05' }),
    ];
    const livePrice = 950_000;
    const summary = buildAssetDetail('quarterGold', lots, livePrice);

    const engineValued = valueHoldings(computeHoldings(lots), { quarterGold: livePrice, usd: 3_500 }).find(
      (h) => h.assetKey === 'quarterGold',
    )!;

    expect(summary.quantity).toBe(engineValued.quantity);
    expect(summary.costBasisMinor).toBe(engineValued.costBasisMinor);
    expect(summary.avgCostMinor).toBe(engineValued.avgCostMinor);
    expect(summary.marketValueMinor).toBe(engineValued.marketValueMinor);
    expect(summary.realizedPnlMinor).toBe(engineValued.realizedPnlMinor);
    expect(summary.unrealizedPnlMinor).toBe(engineValued.unrealizedPnlMinor);

    const sellDetail = summary.lots.find((d) => d.lot.id === 's1')!;
    expect(sellDetail.avgCostAtSaleMinor).toBe(850_000);
    expect(sellDetail.realizedPnlMinor).toBe(70_000);
    expect(sellDetail.unitDiffMinor).toBe(70_000);
  });

  it('preserves full history and realized P/L when position is completely sold out', () => {
    const lots: AssetLot[] = [
      makeLot({ id: 'b1', quantity: 2, unitPriceMinor: 800_000, occurredOn: '2026-08-01' }),
      makeLot({ id: 's1', side: 'sell', quantity: 2, unitPriceMinor: 875_000, occurredOn: '2026-09-01' }),
    ];
    const summary = buildAssetDetail('quarterGold', lots, 900_000);

    expect(summary.quantity).toBe(0);
    expect(summary.costBasisMinor).toBe(0);
    expect(summary.marketValueMinor).toBe(0);
    expect(summary.realizedPnlMinor).toBe(150_000);
    expect(summary.lots).toHaveLength(2);
  });

  it('filters by side and sorts by newest, oldest, price_asc, and price_desc', () => {
    const lots: AssetLot[] = [
      makeLot({ id: 'b1', quantity: 1, unitPriceMinor: 820_000, occurredOn: '2026-09-01' }),
      makeLot({ id: 'b2', quantity: 1, unitPriceMinor: 790_000, occurredOn: '2026-10-01' }),
      makeLot({ id: 's1', side: 'sell', quantity: 1, unitPriceMinor: 880_000, occurredOn: '2026-11-01' }),
    ];
    const summary = buildAssetDetail('quarterGold', lots, 850_000);

    expect(filterAndSortAssetLots(summary.lots, 'buy', 'newest').map((d) => d.lot.id)).toEqual(['b2', 'b1']);
    expect(filterAndSortAssetLots(summary.lots, 'sell', 'newest').map((d) => d.lot.id)).toEqual(['s1']);
    expect(filterAndSortAssetLots(summary.lots, 'all', 'oldest').map((d) => d.lot.id)).toEqual(['b1', 'b2', 's1']);
    expect(filterAndSortAssetLots(summary.lots, 'all', 'price_asc').map((d) => d.lot.id)).toEqual(['b2', 'b1', 's1']);
    expect(filterAndSortAssetLots(summary.lots, 'all', 'price_desc').map((d) => d.lot.id)).toEqual(['s1', 'b1', 'b2']);
  });
});
