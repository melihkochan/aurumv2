import { describe, expect, it } from 'vitest';
import { addMonthsKey, daysInMonth } from '../dates';
import {
  accountBalances,
  categoryBreakdown,
  cashflowHistory,
  computeHoldings,
  computeNetFromDeductions,
  generateDueTransactions,
  goalProgress,
  monthlyCashflow,
  netWorth,
  nextOccurrence,
  remainingMonthProjection,
  summarizeAllDebts,
  summarizeDebt,
  upcomingRecurring,
  valueHoldings,
} from '../engine';
import { formatMoney, parseAmountToMinor } from '../money';
import type { Account, AssetLot, Category, DebtRecord, Goal, Recurring, Transaction } from '../types';

const NOW = '2026-01-01T00:00:00.000Z';

const bank: Account = { id: 'bank', name: 'Banka', kind: 'bank', currency: 'TRY', openingBalanceMinor: 100_000, createdAt: NOW };
const cash: Account = { id: 'cash', name: 'Nakit', kind: 'cash', currency: 'TRY', openingBalanceMinor: 0, createdAt: NOW };
const usdAcc: Account = { id: 'usd', name: 'Dolar Hesabı', kind: 'bank', currency: 'USD', openingBalanceMinor: 50_000, createdAt: NOW };

function tx(p: Partial<Transaction> & Pick<Transaction, 'id' | 'kind' | 'amountMinor' | 'accountId'>): Transaction {
  return { occurredOn: '2026-10-05', status: 'done', createdAt: NOW, ...p };
}

describe('para biçimlendirme', () => {
  it('TR biçiminde yazar', () => {
    expect(formatMoney(123_456_789)).toBe('₺1.234.567,89');
    expect(formatMoney(-5_000, { signed: true })).toBe('-₺50,00');
    expect(formatMoney(5_000, { signed: true })).toBe('+₺50,00');
    expect(formatMoney(5_000, { hidden: true })).toBe('₺••••••');
    expect(formatMoney(150_000, { decimals: false })).toBe('₺1.500');
  });
  it('girdiyi kuruşa çevirir', () => {
    expect(parseAmountToMinor('1.250,50')).toBe(125_050);
    expect(parseAmountToMinor('57700')).toBe(5_770_000);
    expect(parseAmountToMinor('abc')).toBe(0);
  });
});

describe('hesap bakiyeleri', () => {
  it('gelir, gider ve transferi doğru işler; planlıyı saymaz', () => {
    const txs = [
      tx({ id: '1', kind: 'income', amountMinor: 5_770_000, accountId: 'bank' }),
      tx({ id: '2', kind: 'expense', amountMinor: 120_000, accountId: 'bank' }),
      tx({ id: '3', kind: 'transfer', amountMinor: 300_000, accountId: 'bank', toAccountId: 'cash' }),
      tx({ id: '4', kind: 'expense', amountMinor: 999_999, accountId: 'bank', status: 'planned' }),
    ];
    const b = accountBalances([bank, cash], txs);
    expect(b.bank).toBe(100_000 + 5_770_000 - 120_000 - 300_000);
    expect(b.cash).toBe(300_000);
  });

  it('altın alışı hesabı düşürür, satışı artırır', () => {
    const lots: AssetLot[] = [
      { id: 'l1', assetKey: 'quarterGold', side: 'buy', quantity: 2, unitPriceMinor: 840_000, occurredOn: '2026-09-01', fundingAccountId: 'bank', createdAt: NOW },
      { id: 'l2', assetKey: 'quarterGold', side: 'sell', quantity: 1, unitPriceMinor: 900_000, occurredOn: '2026-10-01', fundingAccountId: 'bank', createdAt: NOW },
    ];
    const b = accountBalances([bank], [], lots);
    expect(b.bank).toBe(100_000 - 1_680_000 + 900_000);
  });
});

describe('altın portföyü (WAC)', () => {
  const lots: AssetLot[] = [
    { id: 'a', assetKey: 'quarterGold', side: 'buy', quantity: 2, unitPriceMinor: 840_000, occurredOn: '2026-08-01', createdAt: '1' },
    { id: 'b', assetKey: 'quarterGold', side: 'buy', quantity: 1, unitPriceMinor: 850_000, occurredOn: '2026-09-01', createdAt: '2' },
    { id: 'c', assetKey: 'quarterGold', side: 'sell', quantity: 1, unitPriceMinor: 900_000, occurredOn: '2026-10-01', createdAt: '3' },
  ];

  it('ortalama maliyeti ve gerçekleşen kârı hesaplar', () => {
    const [h] = computeHoldings(lots);
    expect(h).toBeDefined();
    // maliyet: 2*840000 + 850000 = 2530000, ort = 843333.33
    expect(h!.quantity).toBe(2);
    const avg = 2_530_000 / 3;
    expect(h!.costBasisMinor).toBe(2_530_000 - Math.round(avg));
    expect(h!.realizedPnlMinor).toBe(900_000 - Math.round(avg));
  });

  it('piyasa değeri ve kâr/zararı hesaplar', () => {
    const holdings = computeHoldings(lots);
    const [v] = valueHoldings(holdings, { quarterGold: 842_000 });
    expect(v!.marketValueMinor).toBe(1_684_000);
    expect(v!.unrealizedPnlMinor).toBe(1_684_000 - v!.costBasisMinor);
    expect(v!.pnlPercent).toBeLessThan(0);
  });

  it('eldekinden fazla satışı sınırlar', () => {
    const [h] = computeHoldings([
      { id: 'x', assetKey: 'gramGold', side: 'buy', quantity: 1, unitPriceMinor: 500_000, occurredOn: '2026-01-01', createdAt: '1' },
      { id: 'y', assetKey: 'gramGold', side: 'sell', quantity: 5, unitPriceMinor: 510_000, occurredOn: '2026-01-02', createdAt: '2' },
    ]);
    expect(h!.quantity).toBe(0);
    expect(h!.costBasisMinor).toBe(0);
  });
});

describe('net varlık', () => {
  it('döviz hesabını TRY karşılığıyla toplar', () => {
    const accounts = [bank, usdAcc];
    const balances = accountBalances(accounts, []);
    const prices = { usd: 4_000 };
    const nw = netWorth(accounts, balances, [], prices);
    // 500 USD * 40 TL = 20.000 TL = 2.000.000 kuruş
    expect(nw.liquidMinor).toBe(100_000 + 2_000_000);
    expect(nw.totalMinor).toBe(nw.liquidMinor);
  });
});

describe('nakit akışı', () => {
  const cats: Category[] = [
    { id: 'rent', name: 'Kira', kind: 'expense', icon: 'Home' },
    { id: 'food', name: 'Market', kind: 'expense', icon: 'ShoppingCart' },
  ];
  const txs = [
    tx({ id: '1', kind: 'income', amountMinor: 5_000_000, accountId: 'bank', occurredOn: '2026-10-01' }),
    tx({ id: '2', kind: 'expense', amountMinor: 1_500_000, accountId: 'bank', categoryId: 'rent', occurredOn: '2026-10-02' }),
    tx({ id: '3', kind: 'expense', amountMinor: 500_000, accountId: 'bank', categoryId: 'food', occurredOn: '2026-10-10' }),
    tx({ id: '4', kind: 'expense', amountMinor: 250_000, accountId: 'bank', occurredOn: '2026-10-11' }),
    tx({ id: '5', kind: 'expense', amountMinor: 800_000, accountId: 'bank', occurredOn: '2026-10-28', status: 'planned' }),
    tx({ id: '6', kind: 'transfer', amountMinor: 700_000, accountId: 'bank', toAccountId: 'cash', occurredOn: '2026-10-12' }),
    tx({ id: '7', kind: 'expense', amountMinor: 100_000, accountId: 'bank', occurredOn: '2026-09-12' }),
  ];

  it('aylık özeti verir (transfer sayılmaz)', () => {
    const cf = monthlyCashflow(txs, '2026-10');
    expect(cf.incomeMinor).toBe(5_000_000);
    expect(cf.expenseMinor).toBe(2_250_000);
    expect(cf.netMinor).toBe(2_750_000);
    expect(cf.plannedExpenseMinor).toBe(800_000);
  });

  it('kategori dağılımını büyükten küçüğe sıralar, kategorisizi Diğer yapar', () => {
    const items = categoryBreakdown(txs, cats, '2026-10', 'expense');
    expect(items.map((i) => i.name)).toEqual(['Kira', 'Market', 'Diğer']);
    expect(items[0]!.share).toBeCloseTo(1_500_000 / 2_250_000);
  });

  it('geçmiş aylık seriyi üretir', () => {
    const hist = cashflowHistory(txs, '2026-10', 3);
    expect(hist.map((h) => h.month)).toEqual(['2026-08', '2026-09', '2026-10']);
    expect(hist[1]!.expenseMinor).toBe(100_000);
  });
});

describe('tekrarlayan işlemler ve taksitler', () => {
  const salary: Recurring = {
    id: 'salary', kind: 'income', name: 'Maaş', amountMinor: 5_770_000, accountId: 'bank',
    frequency: 'monthly', dayOfMonth: 1, startOn: '2026-09-01', active: true, createdAt: NOW,
  };

  it('vadesi gelenleri üretir ve tekrar üretmez (idempotent)', () => {
    const run1 = generateDueTransactions([salary], new Set(), '2026-10-15', NOW);
    expect(run1.transactions.map((t) => t.occurredOn)).toEqual(['2026-09-01', '2026-10-01']);
    expect(run1.transactions.every((t) => t.status === 'done')).toBe(true);

    const ids = new Set(run1.transactions.map((t) => t.id));
    const run2 = generateDueTransactions(run1.rules, ids, '2026-10-15', NOW);
    expect(run2.transactions).toHaveLength(0);
  });

  it('bugün vadesi olan işlemi dahil eder', () => {
    const run = generateDueTransactions([salary], new Set(), '2026-09-01', NOW);
    expect(run.transactions).toHaveLength(1);
  });

  it('taksit bitince kuralı kapatır ve taksit etiketini yazar', () => {
    const inst: Recurring = {
      id: 'tel', kind: 'expense', name: 'Telefon', amountMinor: 450_000, accountId: 'bank',
      frequency: 'monthly', dayOfMonth: 25, startOn: '2026-08-25', installmentsTotal: 3, active: true, createdAt: NOW,
    };
    const run = generateDueTransactions([inst], new Set(), '2026-10-26', NOW);
    expect(run.transactions).toHaveLength(3);
    expect(run.transactions[2]!.note).toBe('Telefon (3/3)');
    expect(run.rules[0]!.active).toBe(false);
  });

  it('31. gün kuralını kısa aylarda ay sonuna sabitler', () => {
    const rule: Recurring = { ...salary, id: 'r31', dayOfMonth: 31, startOn: '2026-01-31' };
    const run = generateDueTransactions([rule], new Set(), '2026-03-01', NOW);
    expect(run.transactions.map((t) => t.occurredOn)).toEqual(['2026-01-31', '2026-02-28']);
    expect(daysInMonth(2026, 2)).toBe(28);
  });

  it('sıradaki ve yaklaşan ödemeleri bulur', () => {
    expect(nextOccurrence(salary, '2026-10-15')).toBe('2026-11-01');
    const up = upcomingRecurring([salary], '2026-10-15', 30);
    expect(up.map((u) => u.date)).toEqual(['2026-11-01']);
  });

  it('ay sonuna kadar beklenen gelir/gideri hesaplar', () => {
    const rent: Recurring = { ...salary, id: 'rent', kind: 'expense', amountMinor: 1_500_000, dayOfMonth: 28, startOn: '2026-01-28' };
    const p = remainingMonthProjection([salary, rent], '2026-10-15');
    expect(p.expenseMinor).toBe(1_500_000);
    expect(p.incomeMinor).toBe(0);
  });

  it('ay anahtarı aritmetiği yıl geçişini yönetir', () => {
    expect(addMonthsKey('2026-11', 3)).toBe('2027-02');
    expect(addMonthsKey('2026-01', -1)).toBe('2025-12');
  });
});

describe('hedefler', () => {
  const goal: Goal = { id: 'g', title: 'Tatil', icon: 'Plane', targetMinor: 3_000_000, savedMinor: 1_000_000, targetOn: '2027-04-15', createdAt: NOW };

  it('ilerleme ve aylık gereken tutarı hesaplar', () => {
    const p = goalProgress(goal, '2026-12-05');
    expect(p.pct).toBeCloseTo(1 / 3);
    expect(p.remainingMinor).toBe(2_000_000);
    expect(p.monthsLeft).toBe(4);
    expect(p.monthlyNeededMinor).toBe(500_000);
  });

  it('tamamlanan hedefi işaretler', () => {
    const p = goalProgress({ ...goal, savedMinor: 3_000_000 }, '2026-12-05');
    expect(p.done).toBe(true);
    expect(p.pct).toBe(1);
  });
});

describe('maaş kesintileri ve borç/alacak defteri', () => {
  it('brüt maaştan kesintileri düşerek neti hesaplar', () => {
    const res = computeNetFromDeductions(7_500_000, [
      { id: 'd1', label: 'İcra', amountMinor: 1_450_000 },
      { id: 'd2', label: 'BES', amountMinor: 280_000 },
    ]);
    expect(res.totalDeductionsMinor).toBe(1_730_000);
    expect(res.netMinor).toBe(5_770_000);
  });

  it('altın borcunda parçalı alımları, ortalama maliyeti ve kalan bakiyeyi hesaplar', () => {
    const abimDebt: DebtRecord = {
      id: 'd_abim',
      direction: 'owe',
      personName: 'Abim',
      unit: 'quarterGold',
      totalAmount: 7,
      payments: [
        { id: 'p1', quantity: 1, unitPriceMinor: 815_000, totalPaidMinor: 815_000, occurredOn: '2026-09-14', fundingAccountId: 'bank', createdAt: NOW },
        { id: 'p2', quantity: 1, unitPriceMinor: 835_000, totalPaidMinor: 835_000, occurredOn: '2026-10-10', fundingAccountId: 'bank', createdAt: NOW },
      ],
      createdAt: NOW,
    };
    const s = summarizeDebt(abimDebt, { quarterGold: 842_000 });
    expect(s.paidAmount).toBe(2);
    expect(s.remainingAmount).toBe(5);
    expect(s.avgPaidUnitPriceMinor).toBe(825_000);
    expect(s.remainingTryMinor).toBe(4_210_000);
    expect(s.settled).toBe(false);

    const bal = accountBalances([bank], [], [], [abimDebt]);
    expect(bal.bank).toBe(100_000 - 815_000 - 835_000);
  });

  it('TL alacağında tahsilatı hesaba ekler', () => {
    const emirhan: DebtRecord = {
      id: 'd_emirhan',
      direction: 'owed',
      personName: 'Emirhan',
      unit: 'TRY',
      totalAmount: 450_000,
      payments: [
        { id: 'p1', quantity: 1, unitPriceMinor: 150_000, totalPaidMinor: 150_000, occurredOn: '2026-11-01', fundingAccountId: 'bank', createdAt: NOW },
      ],
      createdAt: NOW,
    };
    const all = summarizeAllDebts([emirhan], {});
    expect(all.totalOwedTryMinor).toBe(300_000);
    expect(all.activeCount).toBe(1);
    expect(accountBalances([bank], [], [], [emirhan]).bank).toBe(250_000);
  });
});
