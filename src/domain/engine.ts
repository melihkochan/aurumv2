import {
  addDaysISO,
  addMonthsKey,
  daysInMonth,
  diffMonths,
  monthKey,
  parseISO,
  toISO,
} from './dates';
import { ASSETS } from './market';
import type {
  Account,
  AssetKey,
  AssetLot,
  Category,
  DebtRecord,
  Goal,
  ISODate,
  PriceMap,
  Recurring,
  Transaction,
  TransactionDeduction,
} from './types';

/* ------------------------------------------------------------------ */
/* Hesap bakiyeleri                                                    */
/* ------------------------------------------------------------------ */

export function lotTotalMinor(lot: Pick<AssetLot, 'quantity' | 'unitPriceMinor'>): number {
  return Math.round(lot.quantity * lot.unitPriceMinor);
}

export function accountBalances(
  accounts: readonly Account[],
  txs: readonly Transaction[],
  lots: readonly AssetLot[] = [],
  debts: readonly DebtRecord[] = [],
): Record<string, number> {
  const balances: Record<string, number> = {};
  for (const a of accounts) balances[a.id] = a.openingBalanceMinor;

  for (const tx of txs) {
    if (tx.status !== 'done') continue;
    const amt = Math.max(0, tx.amountMinor);
    if (tx.kind === 'income') {
      if (tx.accountId in balances) balances[tx.accountId]! += amt;
    } else if (tx.kind === 'expense') {
      if (tx.accountId in balances) balances[tx.accountId]! -= amt;
    } else if (tx.kind === 'transfer') {
      if (tx.accountId in balances) balances[tx.accountId]! -= amt;
      if (tx.toAccountId && tx.toAccountId in balances) balances[tx.toAccountId]! += amt;
    }
  }

  for (const lot of lots) {
    if (!lot.fundingAccountId || !(lot.fundingAccountId in balances)) continue;
    const total = Math.max(0, lotTotalMinor(lot));
    balances[lot.fundingAccountId]! += lot.side === 'sell' ? total : -total;
  }

  for (const debt of debts) {
    for (const p of debt.payments) {
      if (!p.fundingAccountId || !(p.fundingAccountId in balances)) continue;
      if (p.paymentSource === 'portfolio') continue;
      const paid = Math.max(0, p.totalPaidMinor);
      balances[p.fundingAccountId]! += debt.direction === 'owed' ? paid : -paid;
    }
  }

  return balances;
}

export function computeNetFromDeductions(
  grossMinor: number,
  deductions: readonly TransactionDeduction[],
): { totalDeductionsMinor: number; netMinor: number } {
  const totalDeductionsMinor = deductions.reduce((sum, d) => sum + Math.max(0, d.amountMinor), 0);
  const netMinor = Math.max(0, grossMinor - totalDeductionsMinor);
  return { totalDeductionsMinor, netMinor };
}

/**
 * Kullanıcının eline geçen net tutar üzerinden bilgi amaçlı kesintilerle kesintisiz brüt tutarı hesaplar.
 * Hesaba giren net (`netMinor`) asla azaltılmaz.
 */
export function computeGrossFromNet(
  netMinor: number,
  deductions: readonly TransactionDeduction[],
): { totalDeductionsMinor: number; grossMinor: number } {
  const totalDeductionsMinor = deductions.reduce((sum, d) => sum + Math.max(0, d.amountMinor), 0);
  return { totalDeductionsMinor, grossMinor: Math.max(0, netMinor) + totalDeductionsMinor };
}

/* ------------------------------------------------------------------ */
/* Varlıklar: ağırlıklı ortalama maliyet (WAC)                         */
/* ------------------------------------------------------------------ */

export interface Holding {
  assetKey: AssetKey;
  quantity: number;
  costBasisMinor: number;
  avgCostMinor: number;
  realizedPnlMinor: number;
}

export interface ValuedHolding extends Holding {
  priceMinor: number;
  marketValueMinor: number;
  unrealizedPnlMinor: number;
  pnlPercent: number;
}

const EPS = 1e-9;

export function computeHoldings(lots: readonly AssetLot[]): Holding[] {
  const sorted = [...lots].sort((a, b) => {
    if (a.occurredOn !== b.occurredOn) return a.occurredOn.localeCompare(b.occurredOn);
    if (a.createdAt !== b.createdAt) return a.createdAt.localeCompare(b.createdAt);
    if (a.side !== b.side) return a.side === 'buy' ? -1 : 1;
    return 0;
  });
  const map = new Map<AssetKey, Holding>();

  for (const lot of sorted) {
    const h =
      map.get(lot.assetKey) ??
      ({ assetKey: lot.assetKey, quantity: 0, costBasisMinor: 0, avgCostMinor: 0, realizedPnlMinor: 0 } as Holding);

    if (lot.side === 'buy') {
      h.quantity += lot.quantity;
      h.costBasisMinor += lotTotalMinor(lot);
    } else {
      const sellQty = Math.min(lot.quantity, h.quantity);
      if (sellQty > EPS) {
        const avg = h.quantity > EPS ? h.costBasisMinor / h.quantity : 0;
        const costRemoved = Math.round(avg * sellQty);
        const proceeds = Math.round(sellQty * lot.unitPriceMinor);
        h.realizedPnlMinor += proceeds - costRemoved;
        h.costBasisMinor -= costRemoved;
        h.quantity -= sellQty;
      }
    }

    if (h.quantity < EPS) {
      h.quantity = 0;
      h.costBasisMinor = 0;
    }
    h.avgCostMinor = h.quantity > EPS ? Math.round(h.costBasisMinor / h.quantity) : 0;
    map.set(lot.assetKey, h);
  }

  return [...map.values()];
}

export function valueHoldings(holdings: readonly Holding[], prices: PriceMap): ValuedHolding[] {
  return holdings.map((h) => {
    const priceMinor = prices[h.assetKey] ?? 0;
    const marketValueMinor = Math.round(h.quantity * priceMinor);
    const unrealizedPnlMinor = marketValueMinor - h.costBasisMinor;
    const pnlPercent = h.costBasisMinor > 0 ? (unrealizedPnlMinor / h.costBasisMinor) * 100 : 0;
    return { ...h, priceMinor, marketValueMinor, unrealizedPnlMinor, pnlPercent };
  });
}

/* ------------------------------------------------------------------ */
/* Net varlık                                                          */
/* ------------------------------------------------------------------ */

export interface NetWorth {
  liquidMinor: number;
  cashAssetsMinor: number;
  cardDebtMinor: number;
  assetsMinor: number;
  debtsPayableMinor: number;
  receivablesMinor: number;
  grossAssetsMinor: number;
  totalLiabilitiesMinor: number;
  totalMinor: number;
}

/**
 * Döviz hesaplarını TRY'ye çevirir; kredi kartı borçlarını, verilen/alınan borçları
 * ve altın/döviz portföyünü kapsayan net varlığı hesaplar.
 */
export function netWorth(
  accounts: readonly Account[],
  balances: Record<string, number>,
  valued: readonly ValuedHolding[],
  prices: PriceMap,
  debts: readonly DebtRecord[] = [],
): NetWorth {
  let liquidMinor = 0;
  let cashAssetsMinor = 0;
  let cardDebtMinor = 0;

  for (const a of accounts) {
    const bal = balances[a.id] ?? 0;
    const tryMinor =
      a.currency === 'TRY'
        ? bal
        : Math.round((bal / 100) * (prices[a.currency === 'USD' ? 'usd' : 'eur'] ?? 0));
    liquidMinor += tryMinor;
    if (tryMinor >= 0) cashAssetsMinor += tryMinor;
    else cardDebtMinor += Math.abs(tryMinor);
  }

  const assetsMinor = valued.reduce((s, h) => s + h.marketValueMinor, 0);
  const debtTotals = summarizeAllDebts(debts, prices);
  const debtsPayableMinor = debtTotals.totalOweTryMinor;
  const receivablesMinor = debtTotals.totalOwedTryMinor;

  const grossAssetsMinor = cashAssetsMinor + assetsMinor + receivablesMinor;
  const totalLiabilitiesMinor = cardDebtMinor + debtsPayableMinor;
  const totalMinor = grossAssetsMinor - totalLiabilitiesMinor;

  return {
    liquidMinor,
    cashAssetsMinor,
    cardDebtMinor,
    assetsMinor,
    debtsPayableMinor,
    receivablesMinor,
    grossAssetsMinor,
    totalLiabilitiesMinor,
    totalMinor,
  };
}

/* ------------------------------------------------------------------ */
/* Nakit akışı                                                         */
/* ------------------------------------------------------------------ */

export interface MonthlyCashflow {
  incomeMinor: number;
  expenseMinor: number;
  netMinor: number;
  plannedIncomeMinor: number;
  plannedExpenseMinor: number;
}

export function monthlyCashflow(
  txs: readonly Transaction[],
  month: string,
  lots: readonly AssetLot[] = [],
  debts: readonly DebtRecord[] = [],
): MonthlyCashflow {
  const r: MonthlyCashflow = {
    incomeMinor: 0,
    expenseMinor: 0,
    netMinor: 0,
    plannedIncomeMinor: 0,
    plannedExpenseMinor: 0,
  };
  for (const tx of txs) {
    if (tx.kind === 'transfer' || monthKey(tx.occurredOn) !== month) continue;
    if (tx.status === 'done') {
      if (tx.kind === 'income') r.incomeMinor += tx.amountMinor;
      else r.expenseMinor += tx.amountMinor;
    } else {
      if (tx.kind === 'income') r.plannedIncomeMinor += tx.amountMinor;
      else r.plannedExpenseMinor += tx.amountMinor;
    }
  }
  for (const lot of lots) {
    if (monthKey(lot.occurredOn) !== month || !lot.fundingAccountId) continue;
    const total = lotTotalMinor(lot);
    if (lot.side === 'buy') r.expenseMinor += total;
    else r.incomeMinor += total;
  }
  for (const debt of debts) {
    for (const p of debt.payments) {
      if (monthKey(p.occurredOn) !== month) continue;
      if (p.paymentSource === 'portfolio' || !p.fundingAccountId) continue;
      if (debt.direction === 'owe') r.expenseMinor += p.totalPaidMinor;
      else r.incomeMinor += p.totalPaidMinor;
    }
  }
  r.netMinor = r.incomeMinor - r.expenseMinor;
  return r;
}

export interface CategoryShare {
  categoryId: string;
  name: string;
  icon: string;
  amountMinor: number;
  share: number;
}

export function categoryBreakdown(
  txs: readonly Transaction[],
  categories: readonly Category[],
  month: string,
  kind: 'income' | 'expense',
  lots: readonly AssetLot[] = [],
  debts: readonly DebtRecord[] = [],
): CategoryShare[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const sums = new Map<string, number>();
  let total = 0;
  for (const tx of txs) {
    if (tx.kind !== kind || tx.status !== 'done' || monthKey(tx.occurredOn) !== month) continue;
    const key = tx.categoryId && byId.has(tx.categoryId) ? tx.categoryId : 'other';
    sums.set(key, (sums.get(key) ?? 0) + tx.amountMinor);
    total += tx.amountMinor;
  }
  for (const lot of lots) {
    if (monthKey(lot.occurredOn) !== month || !lot.fundingAccountId) continue;
    const matchKind = lot.side === 'buy' ? 'expense' : 'income';
    if (matchKind !== kind) continue;
    const amt = lotTotalMinor(lot);
    sums.set('gold_fx', (sums.get('gold_fx') ?? 0) + amt);
    total += amt;
  }
  for (const debt of debts) {
    const matchKind = debt.direction === 'owe' ? 'expense' : 'income';
    if (matchKind !== kind) continue;
    for (const p of debt.payments) {
      if (monthKey(p.occurredOn) !== month) continue;
      if (p.paymentSource === 'portfolio' || !p.fundingAccountId) continue;
      sums.set('debt_payment', (sums.get('debt_payment') ?? 0) + p.totalPaidMinor);
      total += p.totalPaidMinor;
    }
  }
  return [...sums.entries()]
    .map(([categoryId, amountMinor]) => {
      if (categoryId === 'gold_fx') {
        return {
          categoryId,
          name: 'Altın & Döviz',
          icon: 'Coins',
          amountMinor,
          share: total > 0 ? amountMinor / total : 0,
        };
      }
      if (categoryId === 'debt_payment') {
        return {
          categoryId,
          name: 'Borç Ödemesi',
          icon: 'ArrowLeftRight',
          amountMinor,
          share: total > 0 ? amountMinor / total : 0,
        };
      }
      const cat = byId.get(categoryId);
      return {
        categoryId,
        name: cat?.name ?? 'Diğer',
        icon: cat?.icon ?? 'Circle',
        amountMinor,
        share: total > 0 ? amountMinor / total : 0,
      };
    })
    .sort((a, b) => b.amountMinor - a.amountMinor);
}

export interface SubcategoryShare {
  label: string;
  amountMinor: number;
  count: number;
  share: number;
}

/**
 * Seçili ay ve kategori içindeki alt kalem (İnternet, Su, Ekmek, Kola, Çeyrek Altın...) dağılımını çıkarır.
 * Varsa ürün satırlarını (`lineItems`), yoksa `subcategory` veya işlem notunu kullanır.
 */
export function subcategoryBreakdown(
  txs: readonly Transaction[],
  month: string,
  categoryId: string,
  lots: readonly AssetLot[] = [],
  debts: readonly DebtRecord[] = [],
): SubcategoryShare[] {
  const agg = new Map<string, { label: string; amountMinor: number; count: number }>();
  let total = 0;

  const addEntry = (rawLabel: string, amountMinor: number) => {
    if (amountMinor <= 0) return;
    const label = rawLabel.trim() || 'Diğer';
    const key = label.toLocaleLowerCase('tr-TR');
    const cur = agg.get(key) ?? { label, amountMinor: 0, count: 0 };
    cur.amountMinor += amountMinor;
    cur.count += 1;
    agg.set(key, cur);
    total += amountMinor;
  };

  if (categoryId === 'gold_fx') {
    for (const lot of lots) {
      if (lot.side !== 'buy' || !lot.fundingAccountId || monthKey(lot.occurredOn) !== month) continue;
      addEntry(ASSETS[lot.assetKey].name, lotTotalMinor(lot));
    }
    return [...agg.values()]
      .map((entry) => ({
        ...entry,
        share: total > 0 ? entry.amountMinor / total : 0,
      }))
      .sort((a, b) => b.amountMinor - a.amountMinor);
  }

  if (categoryId === 'debt_payment') {
    for (const debt of debts) {
      if (debt.direction !== 'owe') continue;
      for (const p of debt.payments) {
        if (monthKey(p.occurredOn) !== month) continue;
        if (p.paymentSource === 'portfolio' || !p.fundingAccountId) continue;
        addEntry(debt.personName, p.totalPaidMinor);
      }
    }
    return [...agg.values()]
      .map((entry) => ({
        ...entry,
        share: total > 0 ? entry.amountMinor / total : 0,
      }))
      .sort((a, b) => b.amountMinor - a.amountMinor);
  }

  for (const tx of txs) {
    if (tx.kind !== 'expense' || tx.status !== 'done' || monthKey(tx.occurredOn) !== month) continue;
    const resolvedCat = tx.categoryId || 'other';
    if (resolvedCat !== categoryId) continue;

    if (tx.lineItems && tx.lineItems.length > 0) {
      let itemSum = 0;
      for (const item of tx.lineItems) {
        const amt = Math.max(0, item.amountMinor);
        itemSum += amt;
        addEntry(item.label, amt);
      }
      if (tx.amountMinor > itemSum) {
        addEntry(tx.subcategory || tx.note || 'Diğer', tx.amountMinor - itemSum);
      }
    } else {
      addEntry(tx.subcategory || tx.note || 'Diğer', tx.amountMinor);
    }
  }

  return [...agg.values()]
    .map((entry) => ({
      ...entry,
      share: total > 0 ? entry.amountMinor / total : 0,
    }))
    .sort((a, b) => b.amountMinor - a.amountMinor);
}

export interface MonthlyOutflowBreakdown {
  expenseMinor: number;
  debtPaidCashMinor: number;
  debtPaidPortfolioMinor: number;
  debtPaidTotalMinor: number;
  debtCollectedMinor: number;
  assetBuyMinor: number;
  assetSellMinor: number;
  totalCashOutMinor: number;
}

/**
 * Aylık giderlerin yanında altın/döviz alışları ve nakit/portföy borç ödemelerini de özetler.
 * Portföyden düşülen borç ödemeleri çift nakit çıkışı olarak sayılmaz.
 */
export function monthlyOutflowBreakdown(
  txs: readonly Transaction[],
  debts: readonly DebtRecord[],
  lots: readonly AssetLot[],
  month: string,
): MonthlyOutflowBreakdown {
  const cf = monthlyCashflow(txs, month);
  let debtPaidCashMinor = 0;
  let debtPaidPortfolioMinor = 0;
  let debtCollectedMinor = 0;
  let assetBuyMinor = 0;
  let assetSellMinor = 0;

  for (const debt of debts) {
    for (const p of debt.payments) {
      if (monthKey(p.occurredOn) !== month) continue;
      const paid = Math.max(0, p.totalPaidMinor);
      if (debt.direction === 'owe') {
        if (p.paymentSource === 'portfolio') debtPaidPortfolioMinor += paid;
        else debtPaidCashMinor += paid;
      } else {
        debtCollectedMinor += paid;
      }
    }
  }

  for (const lot of lots) {
    if (monthKey(lot.occurredOn) !== month) continue;
    const total = Math.max(0, lotTotalMinor(lot));
    if (lot.side === 'buy') assetBuyMinor += total;
    else assetSellMinor += total;
  }

  return {
    expenseMinor: cf.expenseMinor,
    debtPaidCashMinor,
    debtPaidPortfolioMinor,
    debtPaidTotalMinor: debtPaidCashMinor + debtPaidPortfolioMinor,
    debtCollectedMinor,
    assetBuyMinor,
    assetSellMinor,
    totalCashOutMinor: cf.expenseMinor + debtPaidCashMinor + assetBuyMinor,
  };
}

export interface MonthPoint {
  month: string;
  incomeMinor: number;
  expenseMinor: number;
}

export function cashflowHistory(
  txs: readonly Transaction[],
  endMonth: string,
  count: number,
  lots: readonly AssetLot[] = [],
  debts: readonly DebtRecord[] = [],
): MonthPoint[] {
  const points: MonthPoint[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const month = addMonthsKey(endMonth, -i);
    const cf = monthlyCashflow(txs, month, lots, debts);
    points.push({ month, incomeMinor: cf.incomeMinor, expenseMinor: cf.expenseMinor });
  }
  return points;
}

/* ------------------------------------------------------------------ */
/* Tekrarlayan işlemler & taksitler                                    */
/* ------------------------------------------------------------------ */

function* occurrences(rule: Recurring): Generator<{ date: ISODate; index: number }> {
  const start = parseISO(rule.startOn);
  let produced = 0;
  for (let k = 0; k < 5000; k++) {
    let date: ISODate;
    if (rule.frequency === 'weekly') {
      date = addDaysISO(rule.startOn, 7 * k);
    } else if (rule.frequency === 'yearly') {
      const y = start.y + k;
      date = toISO(y, start.m, Math.min(start.d, daysInMonth(y, start.m)));
    } else {
      const key = addMonthsKey(monthKey(rule.startOn), k);
      const [y, m] = key.split('-').map(Number);
      const day = Math.min(rule.dayOfMonth, daysInMonth(y ?? 1970, m ?? 1));
      date = toISO(y ?? 1970, m ?? 1, day);
      if (date < rule.startOn) continue;
    }
    if (rule.endOn && date > rule.endOn) return;
    if (rule.installmentsTotal && produced >= rule.installmentsTotal) return;
    yield { date, index: produced };
    produced++;
  }
}

export function nextOccurrence(rule: Recurring, after: ISODate): ISODate | undefined {
  for (const o of occurrences(rule)) {
    if (o.date > after) return o.date;
  }
  return undefined;
}

export interface RecurringRun {
  transactions: Transaction[];
  rules: Recurring[];
}

/**
 * Vadesi gelmiş (bugün dahil) tekrarlayan işlemleri tamamlanmış işlem olarak üretir.
 * İdempotenttir: aynı kural/tarih için tekrar üretmez.
 */
export function generateDueTransactions(
  rules: readonly Recurring[],
  existingIds: ReadonlySet<string>,
  today: ISODate,
  nowIso: string = new Date().toISOString(),
): RecurringRun {
  const transactions: Transaction[] = [];
  const updated: Recurring[] = [];

  for (const rule of rules) {
    if (!rule.active) {
      updated.push(rule);
      continue;
    }
    let lastGeneratedOn = rule.lastGeneratedOn;
    for (const o of occurrences(rule)) {
      if (o.date > today) break;
      const id = `rec:${rule.id}:${o.date}`;
      if (existingIds.has(id) || (rule.lastGeneratedOn && o.date <= rule.lastGeneratedOn)) continue;
      const installment = rule.installmentsTotal ? ` (${o.index + 1}/${rule.installmentsTotal})` : '';
      transactions.push({
        id,
        kind: rule.kind,
        amountMinor: rule.amountMinor,
        accountId: rule.accountId,
        categoryId: rule.categoryId,
        note: `${rule.name}${installment}`,
        occurredOn: o.date,
        status: 'done',
        recurringId: rule.id,
        createdAt: nowIso,
      });
      lastGeneratedOn = o.date;
    }
    const finished = (rule.installmentsTotal || rule.endOn) && nextOccurrence(rule, today) === undefined;
    updated.push({ ...rule, lastGeneratedOn, active: finished ? false : rule.active });
  }

  return { transactions, rules: updated };
}

export interface UpcomingItem {
  rule: Recurring;
  date: ISODate;
  installmentLabel?: string;
}

export function upcomingRecurring(
  rules: readonly Recurring[],
  today: ISODate,
  horizonDays: number,
): UpcomingItem[] {
  const until = addDaysISO(today, horizonDays);
  const items: UpcomingItem[] = [];
  for (const rule of rules) {
    if (!rule.active) continue;
    for (const o of occurrences(rule)) {
      if (o.date <= today) continue;
      if (o.date > until) break;
      items.push({
        rule,
        date: o.date,
        installmentLabel: rule.installmentsTotal ? `${o.index + 1}/${rule.installmentsTotal}` : undefined,
      });
    }
  }
  return items.sort((a, b) => a.date.localeCompare(b.date));
}

/** Bu ayın kalanında beklenen gelir/gider (tekrarlayanlardan). */
export function remainingMonthProjection(
  rules: readonly Recurring[],
  today: ISODate,
): { incomeMinor: number; expenseMinor: number } {
  const end = toISO(parseISO(today).y, parseISO(today).m, daysInMonth(parseISO(today).y, parseISO(today).m));
  const days = Math.max(0, diffDays(today, end));
  const items = upcomingRecurring(rules, today, days);
  let incomeMinor = 0;
  let expenseMinor = 0;
  for (const it of items) {
    if (it.rule.kind === 'income') incomeMinor += it.rule.amountMinor;
    else expenseMinor += it.rule.amountMinor;
  }
  return { incomeMinor, expenseMinor };
}

function diffDays(a: ISODate, b: ISODate): number {
  const pa = parseISO(a);
  const pb = parseISO(b);
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86_400_000);
}

/* ------------------------------------------------------------------ */
/* Hedefler                                                            */
/* ------------------------------------------------------------------ */

export interface GoalProgress {
  pct: number;
  remainingMinor: number;
  monthsLeft?: number;
  monthlyNeededMinor?: number;
  done: boolean;
}

export function goalProgress(goal: Goal, today: ISODate): GoalProgress {
  const remainingMinor = Math.max(0, goal.targetMinor - goal.savedMinor);
  const pct = goal.targetMinor > 0 ? Math.min(1, goal.savedMinor / goal.targetMinor) : 0;
  const done = remainingMinor === 0 && goal.targetMinor > 0;
  if (!goal.targetOn || done) return { pct, remainingMinor, done };
  const monthsLeft = Math.max(1, diffMonths(monthKey(today), monthKey(goal.targetOn)));
  return {
    pct,
    remainingMinor,
    monthsLeft,
    monthlyNeededMinor: Math.ceil(remainingMinor / monthsLeft),
    done,
  };
}

/* ------------------------------------------------------------------ */
/* Borç & alacak (TL ve altın/döviz cinsinden)                        */
/* ------------------------------------------------------------------ */

export interface DebtSummary {
  paidAmount: number;
  remainingAmount: number;
  progressPct: number;
  totalPaidTryMinor: number;
  avgPaidUnitPriceMinor: number;
  liveUnitPriceMinor: number;
  remainingTryMinor: number;
  settled: boolean;
}

export function summarizeDebt(debt: DebtRecord, prices: PriceMap): DebtSummary {
  const totalPaidTryMinor = debt.payments.reduce((sum, p) => sum + p.totalPaidMinor, 0);

  if (debt.unit === 'TRY') {
    const paidAmount = totalPaidTryMinor;
    const remainingAmount = Math.max(0, debt.totalAmount - paidAmount);
    const progressPct = debt.totalAmount > 0 ? Math.min(1, paidAmount / debt.totalAmount) : 0;
    return {
      paidAmount,
      remainingAmount,
      progressPct,
      totalPaidTryMinor,
      avgPaidUnitPriceMinor: 0,
      liveUnitPriceMinor: 100,
      remainingTryMinor: remainingAmount,
      settled: remainingAmount <= 0 && debt.totalAmount > 0,
    };
  }

  const paidAmount = debt.payments.reduce((sum, p) => sum + p.quantity, 0);
  const remainingAmount = Math.max(0, Number((debt.totalAmount - paidAmount).toFixed(4)));
  const progressPct = debt.totalAmount > 0 ? Math.min(1, paidAmount / debt.totalAmount) : 0;
  const avgPaidUnitPriceMinor = paidAmount > EPS ? Math.round(totalPaidTryMinor / paidAmount) : 0;
  const liveUnitPriceMinor = prices[debt.unit] ?? 0;
  const remainingTryMinor = Math.round(remainingAmount * liveUnitPriceMinor);

  return {
    paidAmount,
    remainingAmount,
    progressPct,
    totalPaidTryMinor,
    avgPaidUnitPriceMinor,
    liveUnitPriceMinor,
    remainingTryMinor,
    settled: remainingAmount <= EPS && debt.totalAmount > 0,
  };
}

export function summarizeAllDebts(
  debts: readonly DebtRecord[],
  prices: PriceMap,
): { totalOweTryMinor: number; totalOwedTryMinor: number; activeCount: number } {
  let totalOweTryMinor = 0;
  let totalOwedTryMinor = 0;
  let activeCount = 0;

  for (const d of debts) {
    const s = summarizeDebt(d, prices);
    if (!s.settled) activeCount += 1;
    if (d.direction === 'owe') totalOweTryMinor += s.remainingTryMinor;
    else totalOwedTryMinor += s.remainingTryMinor;
  }

  return { totalOweTryMinor, totalOwedTryMinor, activeCount };
}
