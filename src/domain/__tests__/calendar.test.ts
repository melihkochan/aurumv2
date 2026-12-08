import { describe, expect, it } from 'vitest';
import { buildCalendarMonth, buildMonthGrid, filterUpcomingAlerts } from '../calendar';
import type { Account, DebtRecord, PriceMap, Recurring, ReminderPrefs } from '../types';

const NOW = '2026-12-01T00:00:00Z';

const accounts: Account[] = [
  { id: 'acc_bank', name: 'Banka', kind: 'bank', currency: 'TRY', openingBalanceMinor: 5_000_000, createdAt: NOW },
  {
    id: 'acc_card',
    name: 'Kredi Kartı',
    kind: 'card',
    currency: 'TRY',
    openingBalanceMinor: -1_800_000,
    paymentDueDay: 31, // should clamp cleanly to 28 Feb / 30 Nov etc.
    createdAt: NOW,
  },
];

const prices: PriceMap = { quarterGold: 1_000_000 };

describe('Phase 8 — Financial Calendar Engine', () => {
  it('builds a Monday-first 7-column calendar grid for any month', () => {
    const dec2026 = buildMonthGrid('2026-12'); // Dec 1 2026 is Tuesday -> 1 null before
    expect(dec2026[0]).toBeNull();
    expect(dec2026[1]).toBe('2026-12-01');
    expect(dec2026.length % 7).toBe(0);
    expect(dec2026.filter(Boolean)).toHaveLength(31);

    const feb2026 = buildMonthGrid('2026-02');
    expect(feb2026.filter(Boolean)).toHaveLength(28);
  });

  it('expands recurring rules, clamps card due day, includes overdue/upcoming debts & excludes settled debts', () => {
    const recurring: Recurring[] = [
      {
        id: 'rec_salary',
        kind: 'income',
        name: 'Maaş',
        amountMinor: 6_000_000,
        accountId: 'acc_bank',
        frequency: 'monthly',
        dayOfMonth: 1,
        startOn: '2026-10-01',
        active: true,
        createdAt: NOW,
      },
      {
        id: 'rec_phone',
        kind: 'expense',
        name: 'Telefon taksiti',
        amountMinor: 500_000,
        accountId: 'acc_card',
        frequency: 'monthly',
        dayOfMonth: 25,
        startOn: '2026-11-25',
        installmentsTotal: 2,
        active: true,
        createdAt: NOW,
      },
    ];

    const debts: DebtRecord[] = [
      {
        id: 'd_overdue',
        direction: 'owe',
        personName: 'Abim',
        unit: 'quarterGold',
        totalAmount: 2, // ₺20.000
        dueOn: '2026-12-03',
        payments: [],
        createdAt: NOW,
      },
      {
        id: 'd_upcoming',
        direction: 'owed',
        personName: 'Mert',
        unit: 'TRY',
        totalAmount: 400_000,
        dueOn: '2026-12-12',
        payments: [],
        createdAt: NOW,
      },
      {
        id: 'd_settled',
        direction: 'owe',
        personName: 'Kapandı',
        unit: 'TRY',
        totalAmount: 100_000,
        dueOn: '2026-12-15',
        payments: [{ id: 'p1', quantity: 1, unitPriceMinor: 100_000, totalPaidMinor: 100_000, occurredOn: '2026-12-05', createdAt: NOW }],
        createdAt: NOW,
      },
    ];

    const dec = buildCalendarMonth('2026-12', '2026-12-08', {
      recurring,
      accounts,
      balances: { acc_bank: 5_000_000, acc_card: -1_800_000 },
      debts,
      prices,
    });

    // Salary(12-01, done), Overdue Debt(12-03 -> shown on today 12-08), Mert(12-12), Phone 2/2(12-25), Card due(12-31)
    expect(dec.events.some((e) => e.kind === 'salary' && e.status === 'done')).toBe(true);
    expect(dec.events.some((e) => e.kind === 'installment' && e.subtitle.includes('2/2 taksit'))).toBe(true);
    expect(dec.events.some((e) => e.kind === 'card_due' && e.date === '2026-12-31' && e.amountMinor === 1_800_000)).toBe(true);
    expect(dec.events.some((e) => e.kind === 'debt_owe' && e.status === 'overdue')).toBe(true);
    expect(dec.events.some((e) => e.kind === 'debt_owed' && e.date === '2026-12-12')).toBe(true);
    expect(dec.events.some((e) => e.title.includes('Kapandı'))).toBe(false);
    expect(dec.overdueCount).toBe(1);
    expect(dec.totalInflowMinor).toBe(6_000_000 + 400_000);
    expect(dec.totalOutflowMinor).toBe(500_000 + 1_800_000 + 2_000_000);

    // Next month (2027-02): Telefon 2/2 already finished in Dec, Card due clamps to Feb 28!
    const feb = buildCalendarMonth('2027-02', '2026-12-08', {
      recurring,
      accounts,
      balances: { acc_bank: 5_000_000, acc_card: -1_800_000 },
      debts,
      prices,
    });
    expect(feb.events.some((e) => e.kind === 'installment')).toBe(false);
    expect(feb.events.some((e) => e.kind === 'card_due' && e.date === '2027-02-28')).toBe(true);
  });

  it('filters upcoming alerts by reminder preferences horizon and toggles', () => {
    const prefs: ReminderPrefs = {
      upcomingDays: 7,
      salaryAlerts: false,
      billAlerts: true,
      debtAlerts: true,
      cardAlerts: false,
    };
    const dec = buildCalendarMonth('2026-12', '2026-12-08', {
      recurring: [
        {
          id: 'r_sal',
          kind: 'income',
          name: 'Maaş',
          amountMinor: 5_000_000,
          accountId: 'acc_bank',
          frequency: 'monthly',
          dayOfMonth: 10,
          startOn: '2026-12-10',
          active: true,
          createdAt: NOW,
        },
        {
          id: 'r_bill',
          kind: 'expense',
          name: 'İnternet',
          amountMinor: 60_000,
          accountId: 'acc_card',
          frequency: 'monthly',
          dayOfMonth: 12,
          startOn: '2026-12-12',
          active: true,
          createdAt: NOW,
        },
      ],
      accounts: [{ ...accounts[1]!, paymentDueDay: 11 }],
      balances: { acc_bank: 5_000_000, acc_card: -1_000_000 },
      debts: [
        { id: 'd1', direction: 'owe', personName: 'Test', unit: 'TRY', totalAmount: 200_000, dueOn: '2026-12-14', payments: [], createdAt: NOW },
        { id: 'd2', direction: 'owe', personName: 'Uzak', unit: 'TRY', totalAmount: 200_000, dueOn: '2026-12-29', payments: [], createdAt: NOW },
      ],
      prices,
    });

    const alerts = filterUpcomingAlerts(dec.events, '2026-12-08', prefs);
    expect(alerts.map((a) => a.title)).toEqual(['İnternet', 'Test · Borç vadesi']);
  });
});
