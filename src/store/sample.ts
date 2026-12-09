import { DEFAULT_CATEGORIES } from '@/domain/categories';
import { addMonthsKey, daysInMonth, monthKey, toISO, todayISO } from '@/domain/dates';
import { SAMPLE_PRICES } from '@/domain/market';
import type {
  Account,
  AssetLot,
  DebtRecord,
  Goal,
  GoalContribution,
  ISODate,
  Note,
  Recurring,
  Transaction,
  VaultDocument,
} from '@/domain/types';
import type { AurumData } from './createAurumStore';

/** Gerçekçi örnek veri: ekranları denemek için. Tarihler bugüne göre üretilir. */
export function buildSampleData(today: ISODate = todayISO()): Omit<AurumData, 'profile'> {
  const nowIso = new Date().toISOString();
  const thisMonth = monthKey(today);
  const todayDay = Number(today.slice(8, 10));

  /** `monthsAgo` ay önceki ayın `day`. günü; gelecekteyse undefined. */
  const on = (monthsAgo: number, day: number): ISODate | undefined => {
    const key = addMonthsKey(thisMonth, -monthsAgo);
    const [y, m] = key.split('-').map(Number);
    const d = Math.min(day, daysInMonth(y ?? 1970, m ?? 1));
    const iso = toISO(y ?? 1970, m ?? 1, d);
    return iso > today ? undefined : iso;
  };

  const accounts: Account[] = [
    { id: 'acc_bank', name: 'Garanti BBVA', kind: 'bank', currency: 'TRY', openingBalanceMinor: 8_270_000, createdAt: nowIso },
    { id: 'acc_cash', name: 'Nakit Kasa', kind: 'cash', currency: 'TRY', openingBalanceMinor: 500_000, createdAt: nowIso },
    {
      id: 'acc_card',
      name: 'Kredi Kartı',
      kind: 'card',
      currency: 'TRY',
      openingBalanceMinor: 0,
      creditLimitMinor: 7_500_000,
      paymentDueDay: 20,
      createdAt: nowIso,
    },
  ];

  const spend: Array<[number, number, string, number, string, string]> = [
    // [monthsAgo, day, categoryId, amountTL, note, accountId]
    [0, Math.max(1, todayDay - 1), 'grocery', 1_240, 'Migros', 'acc_card'],
    [0, Math.max(1, todayDay - 2), 'dining', 680, 'Akşam yemeği', 'acc_card'],
    [0, Math.max(1, todayDay - 3), 'fuel', 1_850, 'Shell', 'acc_bank'],
    [0, Math.max(1, todayDay - 4), 'subscription', 229.99, 'Spotify Duo', 'acc_card'],
    [0, Math.max(1, todayDay - 5), 'bills', 1_120, 'Elektrik + Doğalgaz', 'acc_bank'],
    [1, 3, 'grocery', 2_480, 'Haftalık market', 'acc_card'],
    [1, 8, 'dining', 940, 'Arkadaşlarla yemek', 'acc_card'],
    [1, 12, 'transport', 650, 'Aylık ulaşım', 'acc_bank'],
    [1, 15, 'health', 1_500, 'Diş kontrolü', 'acc_bank'],
    [1, 21, 'shopping', 3_200, 'Giyim', 'acc_card'],
    [1, 27, 'fuel', 1_700, 'Opet', 'acc_bank'],
    [2, 4, 'grocery', 2_900, 'Market', 'acc_card'],
    [2, 10, 'entertainment', 780, 'Sinema + yemek', 'acc_card'],
    [2, 18, 'bills', 1_340, 'Elektrik + İnternet', 'acc_bank'],
    [2, 24, 'dining', 1_120, 'Dışarıda yemek', 'acc_card'],
  ];

  const transactions: Transaction[] = [
    {
      id: 'sample_tx_salary_cur',
      kind: 'income',
      amountMinor: 5_770_000,
      grossMinor: 7_500_000,
      deductions: [
        { id: 'ded_icra', label: 'İcra kesintisi', amountMinor: 1_450_000 },
        { id: 'ded_bes', label: 'BES', amountMinor: 280_000 },
      ],
      accountId: 'acc_bank',
      categoryId: 'salary',
      note: 'Aylık maaş',
      occurredOn: today,
      status: 'done',
      createdAt: nowIso,
    },
  ];
  let n = 0;
  for (const [monthsAgo, day, categoryId, amountTL, note, accountId] of spend) {
    const occurredOn = on(monthsAgo, day);
    if (!occurredOn) continue;
    n += 1;
    transactions.push({
      id: `sample_tx_${n}`,
      kind: 'expense',
      amountMinor: Math.round(amountTL * 100),
      accountId,
      categoryId,
      note,
      occurredOn,
      status: 'done',
      createdAt: nowIso,
    });
  }
  const bonusOn = on(1, 20);
  if (bonusOn) {
    transactions.push({
      id: 'sample_tx_bonus', kind: 'income', amountMinor: 650_000, accountId: 'acc_bank',
      categoryId: 'freelance', note: 'Freelance iş', occurredOn: bonusOn, status: 'done', createdAt: nowIso,
    });
  }
  const cardPay = on(1, 28);
  if (cardPay) {
    transactions.push({
      id: 'sample_tx_cardpay', kind: 'transfer', amountMinor: 1_200_000, accountId: 'acc_bank',
      toAccountId: 'acc_card', note: 'Kart ödemesi', occurredOn: cardPay, status: 'done', createdAt: nowIso,
    });
  }

  const startSalary = on(3, 1) ?? toISO(2026, 1, 1);
  const startRent = on(3, 5) ?? toISO(2026, 1, 5);
  const startPhone = on(4, 25) ?? toISO(2026, 1, 25);
  const recurring: Recurring[] = [
    { id: 'sample_rec_salary', kind: 'income', name: 'Maaş', amountMinor: 5_770_000, accountId: 'acc_bank', categoryId: 'salary', frequency: 'monthly', dayOfMonth: 1, startOn: startSalary, lastGeneratedOn: on(0, 1) ?? today, active: true, createdAt: nowIso },
    { id: 'sample_rec_rent', kind: 'expense', name: 'Kira', amountMinor: 1_800_000, accountId: 'acc_bank', categoryId: 'rent', frequency: 'monthly', dayOfMonth: 5, startOn: startRent, active: true, createdAt: nowIso },
    { id: 'sample_rec_phone', kind: 'expense', name: 'Telefon taksiti', amountMinor: 450_000, accountId: 'acc_card', categoryId: 'installment', frequency: 'monthly', dayOfMonth: 25, startOn: startPhone, installmentsTotal: 8, active: true, createdAt: nowIso },
    { id: 'sample_rec_net', kind: 'expense', name: 'İnternet', amountMinor: 59_900, accountId: 'acc_card', categoryId: 'bills', frequency: 'monthly', dayOfMonth: 12, startOn: startRent, active: true, createdAt: nowIso },
  ];

  const lotDate = (monthsAgo: number, day: number) => on(monthsAgo, day) ?? today;
  const lots: AssetLot[] = [
    { id: 'sample_lot_1', assetKey: 'quarterGold', side: 'buy', quantity: 2, unitPriceMinor: 806_000, occurredOn: lotDate(3, 14), note: 'Kuyumcu', createdAt: nowIso },
    { id: 'sample_lot_2', assetKey: 'quarterGold', side: 'buy', quantity: 1, unitPriceMinor: 828_000, occurredOn: lotDate(1, 9), note: 'Kuyumcu', createdAt: nowIso },
    { id: 'sample_lot_3', assetKey: 'gramGold', side: 'buy', quantity: 10, unitPriceMinor: 478_000, occurredOn: lotDate(2, 6), createdAt: nowIso },
    { id: 'sample_lot_4', assetKey: 'usd', side: 'buy', quantity: 500, unitPriceMinor: 4_080, occurredOn: lotDate(2, 20), createdAt: nowIso },
  ];

  const goals: Goal[] = [
    { id: 'sample_goal_1', title: 'Tatil', icon: 'Plane', targetMinor: 3_000_000, savedMinor: 1_120_000, targetOn: toISO(Number(addMonthsKey(thisMonth, 6).slice(0, 4)), Number(addMonthsKey(thisMonth, 6).slice(5, 7)), 15), createdAt: nowIso },
    { id: 'sample_goal_2', title: 'Yeni telefon', icon: 'Smartphone', targetMinor: 5_000_000, savedMinor: 800_000, createdAt: nowIso },
    { id: 'sample_goal_3', title: 'Acil durum fonu', icon: 'ShieldCheck', targetMinor: 10_000_000, savedMinor: 3_500_000, createdAt: nowIso },
  ];

  const notes: Note[] = [
    { id: 'sample_note_1', title: 'Bu ay hedef', body: 'Market harcamasını 8.000 TL altında tut. Çeyrek altın için fiyat düşerse bir tane daha al.', pinned: true, createdAt: nowIso, updatedAt: nowIso },
    { id: 'sample_note_2', title: 'Kuyumcu', body: 'Kuyumcukent — ücretsiz kontrol, fiyat farkı ~%1.', pinned: false, createdAt: nowIso, updatedAt: nowIso },
  ];

  const debts: DebtRecord[] = [
    {
      id: 'sample_debt_abim',
      direction: 'owe',
      personName: 'Abim',
      unit: 'quarterGold',
      totalAmount: 7,
      note: 'Düğün / nakit desteği',
      payments: [
        {
          id: 'sample_dp_2',
          quantity: 1,
          unitPriceMinor: 835_000,
          totalPaidMinor: 835_000,
          occurredOn: on(1, 12) ?? today,
          note: 'Kuyumcukent',
          createdAt: nowIso,
        },
        {
          id: 'sample_dp_1',
          quantity: 1,
          unitPriceMinor: 815_000,
          totalPaidMinor: 815_000,
          occurredOn: on(2, 18) ?? today,
          note: 'İlk alım',
          createdAt: nowIso,
        },
      ],
      createdAt: nowIso,
    },
    {
      id: 'sample_debt_emirhan',
      direction: 'owed',
      personName: 'Emirhan',
      unit: 'TRY',
      totalAmount: 450_000,
      note: 'Ortak tatil avansı',
      payments: [
        {
          id: 'sample_dp_3',
          quantity: 1,
          unitPriceMinor: 150_000,
          totalPaidMinor: 150_000,
          occurredOn: on(0, Math.max(1, todayDay - 3)) ?? today,
          note: 'İlk parça',
          createdAt: nowIso,
        },
      ],
      createdAt: nowIso,
    },
  ];

  const goalContributions: GoalContribution[] = [
    {
      id: 'sample_gc_1',
      goalId: 'sample_goal_1',
      deltaMinor: 620_000,
      occurredOn: on(1, 5) ?? today,
      note: 'İlk birikim',
      createdAt: nowIso,
    },
    {
      id: 'sample_gc_2',
      goalId: 'sample_goal_1',
      deltaMinor: 500_000,
      occurredOn: today,
      note: 'Maaş sonrası aktarım',
      createdAt: nowIso,
    },
  ];

  const documents: VaultDocument[] = [
    {
      id: 'sample_doc_salary',
      title: 'Aralık 2026 Maaş Bordrosu',
      fileName: 'aralik-2026-bordro.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 248_640,
      category: 'salary_slip',
      transactionId: 'sample_tx_salary_cur',
      syncStatus: 'local',
      uploadedAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'sample_doc_rent',
      title: 'Kira Sözleşmesi 2026',
      fileName: 'kira-sozlesmesi-2026.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 842_120,
      category: 'rent_agreement',
      syncStatus: 'local',
      uploadedAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  return {
    accounts,
    categories: DEFAULT_CATEGORIES,
    transactions,
    lots,
    recurring,
    goals,
    goalContributions,
    notes,
    debts,
    documents,
    watchlist: [],
    prices: SAMPLE_PRICES,
    pricesUpdatedAt: nowIso,
  };
}
