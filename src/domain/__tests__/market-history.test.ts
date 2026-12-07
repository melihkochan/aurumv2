import { describe, expect, it } from 'vitest';
import {
  combineBinanceCrossKlines,
  computeHistoryStats,
  parseBinanceKlines,
  parseFrankfurterTimeSeries,
} from '../marketHistory';

describe('market history parsers & stats', () => {
  it('parses Binance PAXGTRY klines with troy ounce divisor and anchor scaling', () => {
    const TROY_OUNCE = 31.1034768;
    const raw = [
      [1700003600000, '190000', '191000', '189000', '190000'],
      [1700000000000, '186000', '188000', '185000', '187000'],
    ];
    // Unordered rows -> should sort ascending, divide by troy ounce, then anchor final close to 617681
    const points = parseBinanceKlines(raw, TROY_OUNCE, 617_681);
    expect(points).toHaveLength(2);
    expect(points[0]!.ts).toBe(1700000000000);
    expect(points[1]!.ts).toBe(1700003600000);
    expect(points[1]!.closeMinor).toBe(617_681);
    expect(points[0]!.closeMinor).toBeLessThan(points[1]!.closeMinor);
  });

  it('filters invalid rows in Binance klines safely', () => {
    const raw = [
      ['bad', 'x', 'y', 'z', 'w'],
      [1700000000000, '0', '0', '0', '0'],
      [1700003600000, '50.0', '51.2', '49.8', '51.0'],
    ];
    const points = parseBinanceKlines(raw, 1);
    expect(points).toHaveLength(1);
    expect(points[0]!.closeMinor).toBe(5100);
    expect(points[0]!.highMinor).toBe(5120);
    expect(points[0]!.lowMinor).toBe(4980);
  });

  it('combines EURUSDT and USDTTRY klines aligned by timestamp', () => {
    const eurUsdt = [
      [1700000000000, '1.08', '1.09', '1.07', '1.08'],
      [1700003600000, '1.09', '1.10', '1.08', '1.10'],
      [1700099999000, '1.11', '1.11', '1.11', '1.11'], // no matching quote ts
    ];
    const usdtTry = [
      [1700000000000, '50.0', '50.2', '49.8', '50.0'],
      [1700003600000, '50.0', '50.5', '49.9', '50.5'],
    ];
    const cross = combineBinanceCrossKlines(eurUsdt, usdtTry);
    expect(cross).toHaveLength(2);
    expect(cross[0]!.closeMinor).toBe(5400); // 1.08 * 50.0 * 100
    expect(cross[1]!.closeMinor).toBe(5555); // 1.10 * 50.5 * 100
  });

  it('parses Frankfurter time-series rates chronologically into kuruş', () => {
    const raw = {
      amount: 1.0,
      base: 'USD',
      rates: {
        '2026-11-05': { TRY: 50.45 },
        '2026-11-02': { TRY: 49.95 },
      },
    };
    const pts = parseFrankfurterTimeSeries(raw);
    expect(pts).toHaveLength(2);
    expect(pts[0]!.closeMinor).toBe(4995);
    expect(pts[1]!.closeMinor).toBe(5045);
    expect(pts[0]!.ts).toBeLessThan(pts[1]!.ts);
  });

  it('computes history stats for positive, negative, flat, and empty series', () => {
    expect(computeHistoryStats([])).toEqual({
      firstMinor: 0,
      lastMinor: 0,
      highMinor: 0,
      lowMinor: 0,
      changeMinor: 0,
      changePct: 0,
    });

    const up = computeHistoryStats([
      { ts: 1, closeMinor: 1000, highMinor: 1050, lowMinor: 980 },
      { ts: 2, closeMinor: 1125, highMinor: 1200, lowMinor: 1000 },
    ]);
    expect(up.changeMinor).toBe(125);
    expect(up.changePct).toBe(12.5);
    expect(up.highMinor).toBe(1200);
    expect(up.lowMinor).toBe(980);

    const down = computeHistoryStats([
      { ts: 1, closeMinor: 2000, highMinor: 2000, lowMinor: 1900 },
      { ts: 2, closeMinor: 1800, highMinor: 1950, lowMinor: 1750 },
    ]);
    expect(down.changeMinor).toBe(-200);
    expect(down.changePct).toBe(-10);

    const flat = computeHistoryStats([{ ts: 1, closeMinor: 500, highMinor: 500, lowMinor: 500 }]);
    expect(flat.changeMinor).toBe(0);
    expect(flat.changePct).toBe(0);
  });
});
