import { describe, expect, it } from 'vitest';
import {
  accountBalances,
  computeHoldings,
  computeNetFromDeductions,
  generateDueTransactions,
  netWorth,
  summarizeDebt,
  valueHoldings,
} from '../engine';
import { parseAmountToMinor } from '../money';
import type { Account, AssetLot, DebtRecord, PriceMap, Recurring, Transaction } from '../types';

const NOW = '2026-12-01T10:00:00.000Z';

const bank: Account = {
  id: 'acc_bank',
  name: 'Banka',
  kind: 'bank',
  currency: 'TRY',
  openingBalanceMinor: 10_000_000, // ₺100.000
  createdAt: NOW,
};

const card: Account = {
  id: 'acc_card',
  name: 'Kredi Kartı',
  kind: 'card',
  currency: 'TRY',
  openingBalanceMinor: -2_000_000, // -₺20.000 borç
  createdAt: NOW,
};

const usdBank: Account = {
  id: 'acc_usd',
  name: 'USD Hesap',
  kind: 'bank',
  currency: 'USD',
  openingBalanceMinor: 100_000, // $1.000
  createdAt: NOW,
};

const prices: PriceMap = {
  gramGold: 600_000, // ₺6.000
  quarterGold: 1_000_000, // ₺10.000
  usd: 5_000, // ₺50,00
  eur: 5_500, // ₺55,00
};

describe('PHASE 10 — Financial Engine Audit', () => {
  it('verifies net worth accounting identity across cash, card debt, FX, gold, payables & receivables', () => {
    const accounts = [bank, card, usdBank];
    const lots: AssetLot[] = [
      {
        id: 'l1',
        assetKey: 'gramGold',
        side: 'buy',
        quantity: 10,
        unitPriceMinor: 500_000, // maliyet ₺50.000
        occurredOn: '2026-11-01',
        fundingAccountId: 'acc_bank', // Bankadan ₺50.000 düştü -> ₺50.000 kaldı
        createdAt: NOW,
      },
    ];
    const debts: DebtRecord[] = [
      {
        id: 'd_owe_gold',
        direction: 'owe',
        personName: 'Abim',
        unit: 'quarterGold',
        totalAmount: 3, // 3 çeyrek = ₺30.000 borç
        payments: [],
        createdAt: NOW,
      },
      {
        id: 'd_owed_try',
        direction: 'owed',
        personName: 'Arkadaş',
        unit: 'TRY',
        totalAmount: 1_500_000, // ₺15.000 alacak
        payments: [],
        createdAt: NOW,
      },
    ];

    const balances = accountBalances(accounts, [], lots, debts);
    const holdings = computeHoldings(lots);
    const valued = valueHoldings(holdings, prices);
    const nw = netWorth(accounts, balances, valued, prices, debts);

    expect(nw.cashAssetsMinor).toBe(5_000_000 + 5_000_000); // Banka ₺50k + $1000*50=₺50k = ₺100k
    expect(nw.cardDebtMinor).toBe(2_000_000); // -₺20k
    expect(nw.liquidMinor).toBe(8_000_000); // ₺80k
    expect(nw.assetsMinor).toBe(6_000_000); // 10gr * ₺6.000 = ₺60k
    expect(nw.debtsPayableMinor).toBe(3_000_000); // 3 çeyrek * ₺10.000 = ₺30k
    expect(nw.receivablesMinor).toBe(1_500_000); // ₺15k
    expect(nw.grossAssetsMinor).toBe(10_000_000 + 6_000_000 + 1_500_000);
    expect(nw.totalLiabilitiesMinor).toBe(2_000_000 + 3_000_000);
    expect(nw.grossAssetsMinor - nw.totalLiabilitiesMinor).toBe(nw.totalMinor);
    expect(nw.totalMinor).toBe(12_500_000); // ₺125.000
  });

  it('keeps net worth strictly neutral when paying off TRY debt from bank', () => {
    const baseDebt: DebtRecord = {
      id: 'd1',
      direction: 'owe',
      personName: 'Kişi',
      unit: 'TRY',
      totalAmount: 2_000_000, // ₺20.000
      payments: [],
      createdAt: NOW,
    };
    const paidDebt: DebtRecord = {
      ...baseDebt,
      payments: [
        {
          id: 'p1',
          quantity: 1,
          unitPriceMinor: 500_000,
          totalPaidMinor: 500_000, // Bankadan ₺5.000 ödendi
          occurredOn: '2026-12-05',
          fundingAccountId: 'acc_bank',
          createdAt: NOW,
        },
      ],
    };

    const nwBefore = netWorth([bank], accountBalances([bank], [], [], [baseDebt]), [], prices, [baseDebt]);
    const nwAfter = netWorth([bank], accountBalances([bank], [], [], [paidDebt]), [], prices, [paidDebt]);

    expect(nwAfter.cashAssetsMinor).toBe(nwBefore.cashAssetsMinor - 500_000);
    expect(nwAfter.debtsPayableMinor).toBe(nwBefore.debtsPayableMinor - 500_000);
    expect(nwAfter.totalMinor).toBe(nwBefore.totalMinor);
  });

  it('keeps net worth strictly neutral when collecting receivable into bank', () => {
    const baseReceivable: DebtRecord = {
      id: 'r1',
      direction: 'owed',
      personName: 'Mehmet',
      unit: 'TRY',
      totalAmount: 1_000_000,
      payments: [],
      createdAt: NOW,
    };
    const collected: DebtRecord = {
      ...baseReceivable,
      payments: [
        {
          id: 'p1',
          quantity: 1,
          unitPriceMinor: 400_000,
          totalPaidMinor: 400_000,
          occurredOn: '2026-12-05',
          fundingAccountId: 'acc_bank',
          createdAt: NOW,
        },
      ],
    };

    const nwBefore = netWorth([bank], accountBalances([bank], [], [], [baseReceivable]), [], prices, [baseReceivable]);
    const nwAfter = netWorth([bank], accountBalances([bank], [], [], [collected]), [], prices, [collected]);

    expect(nwAfter.cashAssetsMinor).toBe(nwBefore.cashAssetsMinor + 400_000);
    expect(nwAfter.receivablesMinor).toBe(nwBefore.receivablesMinor - 400_000);
    expect(nwAfter.totalMinor).toBe(nwBefore.totalMinor);
  });

  it('keeps net worth strictly neutral when transferring from bank to credit card', () => {
    const transfer: Transaction = {
      id: 'tx_cc',
      kind: 'transfer',
      amountMinor: 1_500_000, // ₺15.000 kart ödemesi
      accountId: 'acc_bank',
      toAccountId: 'acc_card',
      occurredOn: '2026-12-05',
      status: 'done',
      createdAt: NOW,
    };

    const nwBefore = netWorth([bank, card], accountBalances([bank, card], []), [], prices, []);
    const nwAfter = netWorth([bank, card], accountBalances([bank, card], [transfer]), [], prices, []);

    expect(nwAfter.cashAssetsMinor).toBe(nwBefore.cashAssetsMinor - 1_500_000);
    expect(nwAfter.cardDebtMinor).toBe(nwBefore.cardDebtMinor - 1_500_000);
    expect(nwAfter.liquidMinor).toBe(nwBefore.liquidMinor);
    expect(nwAfter.totalMinor).toBe(nwBefore.totalMinor);
  });

  it('tracks partial gold debt repayment quantity, avg unit cost & live remaining TRY value', () => {
    const debt: DebtRecord = {
      id: 'd_gold',
      direction: 'owe',
      personName: 'Abi',
      unit: 'quarterGold',
      totalAmount: 7,
      payments: [
        {
          id: 'p1',
          quantity: 2,
          unitPriceMinor: 950_000,
          totalPaidMinor: 1_900_000,
          occurredOn: '2026-11-10',
          fundingAccountId: 'acc_bank',
          createdAt: NOW,
        },
        {
          id: 'p2',
          quantity: 1,
          unitPriceMinor: 1_010_000,
          totalPaidMinor: 1_010_000,
          occurredOn: '2026-12-01',
          fundingAccountId: 'acc_bank',
          createdAt: NOW,
        },
      ],
      createdAt: NOW,
    };

    const sum = summarizeDebt(debt, prices);
    expect(sum.paidAmount).toBe(3);
    expect(sum.remainingAmount).toBe(4);
    expect(sum.totalPaidTryMinor).toBe(2_910_000);
    expect(sum.avgPaidUnitPriceMinor).toBe(970_000);
    expect(sum.remainingTryMinor).toBe(4_000_000); // 4 * ₺10.000 canlı kur
    expect(sum.settled).toBe(false);

    const balances = accountBalances([bank], [], [], [debt]);
    expect(balances[bank.id]).toBe(10_000_000 - 2_910_000);
  });

  it('keeps multi-lot WAC independent from current market price across partial sells and re-buys', () => {
    const lots: AssetLot[] = [
      { id: '1', assetKey: 'usd', side: 'buy', quantity: 100, unitPriceMinor: 4_000, occurredOn: '2026-01-01', createdAt: '1' },
      { id: '2', assetKey: 'usd', side: 'buy', quantity: 100, unitPriceMinor: 4_400, occurredOn: '2026-02-01', createdAt: '2' },
      { id: '3', assetKey: 'usd', side: 'sell', quantity: 50, unitPriceMinor: 4_600, occurredOn: '2026-03-01', createdAt: '3' },
      { id: '4', assetKey: 'usd', side: 'buy', quantity: 50, unitPriceMinor: 4_800, occurredOn: '2026-04-01', createdAt: '4' },
    ];
    // Step 1+2: 200 @ 4200 (cost 840_000)
    // Step 3: sell 50 @ 4600 -> cost removed 50*4200=210_000, realized=230_000-210_000=20_000, rem 150 (cost 630_000)
    // Step 4: buy 50 @ 4800 (+240_000) -> qty 200, costBasis 870_000, avg 4_350
    const holdings = computeHoldings(lots);
    const [usdHold] = valueHoldings(holdings, prices);

    expect(usdHold!.quantity).toBe(200);
    expect(usdHold!.costBasisMinor).toBe(870_000);
    expect(usdHold!.avgCostMinor).toBe(4_350);
    expect(usdHold!.realizedPnlMinor).toBe(20_000);
    expect(usdHold!.marketValueMinor).toBe(1_000_000); // 200 * 5_000
    expect(usdHold!.unrealizedPnlMinor).toBe(130_000);
  });

  it('computes net salary after deductions and clamps end-of-month recurring dates safely', () => {
    const { totalDeductionsMinor, netMinor } = computeNetFromDeductions(7_500_000, [
      { id: 'd1', label: 'İcra', amountMinor: 850_000 },
      { id: 'd2', label: 'BES', amountMinor: 250_000 },
    ]);
    expect(totalDeductionsMinor).toBe(1_100_000);
    expect(netMinor).toBe(6_400_000);

    const rule: Recurring = {
      id: 'rent31',
      kind: 'expense',
      name: 'Ay sonu kira',
      amountMinor: 1_500_000,
      accountId: 'acc_bank',
      frequency: 'monthly',
      dayOfMonth: 31,
      startOn: '2026-01-31',
      installmentsTotal: 3,
      active: true,
      createdAt: NOW,
    };
    const run = generateDueTransactions([rule], new Set(), '2026-03-31', NOW);
    expect(run.transactions.map((t) => t.occurredOn)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31']);
    expect(run.rules[0]!.active).toBe(false);
  });

  it('parses both Turkish formatted amounts and mobile dot-decimal amounts accurately', () => {
    expect(parseAmountToMinor('1.250,50')).toBe(125_050);
    expect(parseAmountToMinor('1.250')).toBe(125_000);
    expect(parseAmountToMinor('12,50')).toBe(1_250);
    expect(parseAmountToMinor('125.50')).toBe(12_550);
    expect(parseAmountToMinor('51.5')).toBe(5_150);
    expect(parseAmountToMinor('₺2.400,25')).toBe(240_025);
    expect(parseAmountToMinor('geçersiz')).toBe(0);
  });
});
