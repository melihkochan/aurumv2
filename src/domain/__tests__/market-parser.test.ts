import { describe, expect, it } from 'vitest';
import {
  parseFrankfurterFallback,
  parseTruncgilResponse,
  SAMPLE_PRICES,
} from '../market';

describe('market parsers', () => {
  it('parses valid Trunçgil v4 payload into integer kuruş and changes', () => {
    const samplePayload = {
      Meta_Data: {
        Minutes_Ago: 2,
        Current_Date: '2026-12-07 21:49:00',
        Update_Date: '2026-12-07 21:47:02',
      },
      Rates: {
        USD: { Buying: 51.0044, Selling: 51.0136, Change: 0.05, Type: 'Currency' },
        EUR: { Buying: 55.5248, Selling: 55.5423, Change: 0.49, Type: 'Currency' },
        GRA: { Buying: 6176.07, Selling: 6176.81, Change: -0.51, Type: 'Gold' },
        CEYREKALTIN: { Buying: 10096, Selling: 10262, Change: 0.9, Type: 'Gold' },
        YARIMALTIN: { Buying: 20192, Selling: 20400, Change: 0.6, Type: 'Gold' },
        TAMALTIN: { Buying: 40261, Selling: 40737, Change: 0.83, Type: 'Gold' },
      },
    };

    const parsed = parseTruncgilResponse(samplePayload);
    expect(parsed).not.toBeNull();
    expect(parsed?.source).toBe('live');
    expect(parsed?.providerName).toBe('Trunçgil');
    expect(parsed?.prices.usd).toBe(5101);
    expect(parsed?.prices.eur).toBe(5554);
    expect(parsed?.prices.gramGold).toBe(617681);
    expect(parsed?.prices.quarterGold).toBe(1026200);
    expect(parsed?.prices.halfGold).toBe(2040000);
    expect(parsed?.prices.fullGold).toBe(4073700);
    expect(parsed?.buying.usd).toBe(5100);
    expect(parsed?.changes.gramGold).toBe(-0.51);
    expect(parsed?.changes.quarterGold).toBe(0.9);
    expect(parsed?.updatedAt).toBe('2026-12-07T18:47:02.000Z');
  });

  it('parses Turkish string numbers in legacy payload', () => {
    const legacyPayload = {
      Update_Date: '2026-12-07 10:00:00',
      'gram-altin': { Alış: '6.150,25', Satış: '6.176,81', Değişim: '%-0,51' },
      USD: { Alış: '50,90', Satış: '51,10', Değişim: '%0,15' },
    };

    const parsed = parseTruncgilResponse(legacyPayload);
    expect(parsed).not.toBeNull();
    expect(parsed?.prices.gramGold).toBe(617681);
    expect(parsed?.prices.usd).toBe(5110);
    expect(parsed?.buying.gramGold).toBe(615025);
    expect(parsed?.changes.gramGold).toBe(-0.51);
    expect(parsed?.changes.usd).toBe(0.15);
  });

  it('returns null for invalid or empty Trunçgil payloads', () => {
    expect(parseTruncgilResponse(null)).toBeNull();
    expect(parseTruncgilResponse({})).toBeNull();
    expect(parseTruncgilResponse({ Rates: { USD: { Selling: 0 } } })).toBeNull();
  });

  it('parses Frankfurter ECB fallback while preserving gold rates', () => {
    const fx = parseFrankfurterFallback(
      {
        amount: 1,
        base: 'TRY',
        date: '2026-12-07',
        rates: { USD: 0.02, EUR: 0.018 },
      },
      SAMPLE_PRICES,
      '2026-12-07T18:00:00.000Z',
    );
    expect(fx).not.toBeNull();
    expect(fx?.source).toBe('live');
    expect(fx?.providerName).toBe('Frankfurter (FX)');
    expect(fx?.prices.usd).toBe(5000);
    expect(fx?.prices.eur).toBe(5556);
    expect(fx?.prices.gramGold).toBe(SAMPLE_PRICES.gramGold);
  });
});
