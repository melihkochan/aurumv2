import { addDaysISO, addMonthsKey, daysInMonth, monthKey, parseISO, toISO } from './dates';
import { summarizeDebt } from './engine';
import { ASSETS } from './market';
import { formatQuantity } from './money';
import type {
  Account,
  DebtRecord,
  ISODate,
  PriceMap,
  Recurring,
  ReminderPrefs,
  Transaction,
} from './types';

export type CalendarEventKind =
  | 'salary'
  | 'rent'
  | 'card_due'
  | 'installment'
  | 'subscription'
  | 'bill'
  | 'debt_owe'
  | 'debt_owed';

export type CalendarEventStatus = 'overdue' | 'today' | 'upcoming' | 'done';

export interface CalendarEvent {
  id: string;
  kind: CalendarEventKind;
  date: ISODate;
  title: string;
  subtitle: string;
  amountMinor: number;
  direction: 'in' | 'out';
  status: CalendarEventStatus;
  accountId?: string;
  debtId?: string;
  recurringId?: string;
}

export interface CalendarMonthData {
  month: string;
  events: CalendarEvent[];
  byDate: Record<ISODate, CalendarEvent[]>;
  totalInflowMinor: number;
  totalOutflowMinor: number;
  netMinor: number;
  overdueCount: number;
}

function resolveStatus(date: ISODate, today: ISODate, settledOrDone: boolean = false): CalendarEventStatus {
  if (settledOrDone) return 'done';
  if (date === today) return 'today';
  if (date < today) return 'overdue';
  return 'upcoming';
}

function classifyRecurringKind(rule: Recurring): CalendarEventKind {
  if (rule.kind === 'income') return 'salary';
  if (rule.installmentsTotal && rule.installmentsTotal > 0) return 'installment';
  if (rule.categoryId === 'rent') return 'rent';
  if (rule.categoryId === 'subscription') return 'subscription';
  return 'bill';
}

function expandRuleIntoMonth(
  rule: Recurring,
  targetMonth: string,
): Array<{ date: ISODate; installmentLabel?: string }> {
  const out: Array<{ date: ISODate; installmentLabel?: string }> = [];
  const start = parseISO(rule.startOn);
  const startKey = monthKey(rule.startOn);
  if (targetMonth < startKey) return out;
  if (rule.endOn && monthKey(rule.endOn) < targetMonth) return out;

  let produced = 0;
  for (let k = 0; k < 1200; k++) {
    let date: ISODate;
    if (rule.frequency === 'weekly') {
      date = addDaysISO(rule.startOn, 7 * k);
    } else if (rule.frequency === 'yearly') {
      const y = start.y + k;
      date = toISO(y, start.m, Math.min(start.d, daysInMonth(y, start.m)));
    } else {
      const key = addMonthsKey(startKey, k);
      const [y, m] = key.split('-').map(Number);
      const day = Math.min(rule.dayOfMonth, daysInMonth(y ?? 1970, m ?? 1));
      date = toISO(y ?? 1970, m ?? 1, day);
      if (date < rule.startOn) continue;
    }

    if (rule.endOn && date > rule.endOn) break;
    if (rule.installmentsTotal && produced >= rule.installmentsTotal) break;

    const curMonth = monthKey(date);
    if (curMonth > targetMonth) break;
    if (curMonth === targetMonth) {
      out.push({
        date,
        installmentLabel: rule.installmentsTotal ? `${produced + 1}/${rule.installmentsTotal}` : undefined,
      });
    }
    produced++;
  }

  return out;
}

/** Pazartesi başlangıçlı 7 sütunlu ay takvimi hücreleri üretir. */
export function buildMonthGrid(month: string): Array<ISODate | null> {
  const [yRaw, mRaw] = month.split('-').map(Number);
  const y = yRaw ?? 1970;
  const m = mRaw ?? 1;
  const totalDays = daysInMonth(y, m);
  // getUTCDay(): 0=Paz, 1=Pzt..6=Cts -> Pazartesi=0..Pazar=6
  const firstDow = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;

  const cells: Array<ISODate | null> = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= totalDays; d++) cells.push(toISO(y, m, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function buildCalendarMonth(
  month: string,
  today: ISODate,
  input: {
    recurring: readonly Recurring[];
    accounts: readonly Account[];
    balances: Record<string, number>;
    debts: readonly DebtRecord[];
    prices: PriceMap;
    transactions?: readonly Transaction[];
  },
): CalendarMonthData {
  const events: CalendarEvent[] = [];
  const accMap = new Map(input.accounts.map((a) => [a.id, a]));
  const doneRecIds = new Set(
    (input.transactions ?? [])
      .filter((t) => t.status === 'done' && t.recurringId && monthKey(t.occurredOn) === month)
      .map((t) => `${t.recurringId}:${t.occurredOn}`),
  );

  // 1. Tekrarlayan gelir, kira, fatura, abonelik & taksitler
  for (const rule of input.recurring) {
    if (!rule.active) continue;
    const occs = expandRuleIntoMonth(rule, month);
    const kind = classifyRecurringKind(rule);
    const accName = accMap.get(rule.accountId)?.name ?? 'Hesap';

    for (const occ of occs) {
      const done =
        doneRecIds.has(`${rule.id}:${occ.date}`) ||
        Boolean(rule.lastGeneratedOn && occ.date <= rule.lastGeneratedOn) ||
        occ.date < today;
      const inst = occ.installmentLabel ? ` · ${occ.installmentLabel} taksit` : '';
      events.push({
        id: `cal:rec:${rule.id}:${occ.date}`,
        kind,
        date: occ.date,
        title: rule.name,
        subtitle: `${accName}${inst}`,
        amountMinor: Math.max(0, rule.amountMinor),
        direction: rule.kind === 'income' ? 'in' : 'out',
        status: resolveStatus(occ.date, today, done),
        accountId: rule.accountId,
        recurringId: rule.id,
      });
    }
  }

  // 2. Kredi kartı son ödeme günleri
  const [yRaw, mRaw] = month.split('-').map(Number);
  const y = yRaw ?? 1970;
  const m = mRaw ?? 1;
  const maxDay = daysInMonth(y, m);
  for (const acc of input.accounts) {
    if (acc.archived || acc.kind !== 'card' || !acc.paymentDueDay) continue;
    const day = Math.min(Math.max(1, acc.paymentDueDay), maxDay);
    const dueDate = toISO(y, m, day);
    const bal = input.balances[acc.id] ?? acc.openingBalanceMinor;
    const debtMinor = bal < 0 ? Math.abs(bal) : 0;
    const settled = debtMinor === 0;
    const status = settled
      ? 'done'
      : dueDate === today
        ? 'today'
        : dueDate < today
          ? 'overdue'
          : 'upcoming';

    events.push({
      id: `cal:card:${acc.id}:${dueDate}`,
      kind: 'card_due',
      date: dueDate,
      title: `${acc.name} son ödeme`,
      subtitle: debtMinor > 0 ? 'Güncel dönem borcu' : 'Kart borcu yok',
      amountMinor: debtMinor,
      direction: 'out',
      status,
      accountId: acc.id,
    });
  }

  // 3. Borç ödeme ve alacak tahsilat vadeleri
  const currentMonth = monthKey(today);
  for (const debt of input.debts) {
    if (!debt.dueOn) continue;
    const sum = summarizeDebt(debt, input.prices);
    if (sum.settled) continue;

    const dueMonth = monthKey(debt.dueOn);
    const isOverdueCarried = month === currentMonth && debt.dueOn < today;
    if (dueMonth !== month && !isOverdueCarried) continue;

    const isOwed = debt.direction === 'owed';
    const unitHint =
      debt.unit === 'TRY'
        ? 'TL'
        : `${formatQuantity(sum.remainingAmount)} ${ASSETS[debt.unit].short}`;
    const displayDate = dueMonth === month ? debt.dueOn : today;

    events.push({
      id: `cal:debt:${debt.id}`,
      kind: isOwed ? 'debt_owed' : 'debt_owe',
      date: displayDate,
      title: isOwed ? `${debt.personName} · Tahsilat` : `${debt.personName} · Borç vadesi`,
      subtitle:
        debt.dueOn < today
          ? `Vadesi geçti (${unitHint})`
          : `Kalan: ${unitHint}`,
      amountMinor: sum.remainingTryMinor,
      direction: isOwed ? 'in' : 'out',
      status: debt.dueOn < today ? 'overdue' : debt.dueOn === today ? 'today' : 'upcoming',
      debtId: debt.id,
    });
  }

  events.sort((a, b) => (a.date === b.date ? a.title.localeCompare(b.title) : a.date.localeCompare(b.date)));

  const byDate: Record<ISODate, CalendarEvent[]> = {};
  let totalInflowMinor = 0;
  let totalOutflowMinor = 0;
  let overdueCount = 0;

  for (const ev of events) {
    (byDate[ev.date] ??= []).push(ev);
    if (ev.direction === 'in') totalInflowMinor += ev.amountMinor;
    else totalOutflowMinor += ev.amountMinor;
    if (ev.status === 'overdue') overdueCount += 1;
  }

  return {
    month,
    events,
    byDate,
    totalInflowMinor,
    totalOutflowMinor,
    netMinor: totalInflowMinor - totalOutflowMinor,
    overdueCount,
  };
}

export function filterUpcomingAlerts(
  events: readonly CalendarEvent[],
  today: ISODate,
  prefs: ReminderPrefs,
): CalendarEvent[] {
  const limitDate = addDaysISO(today, Math.max(1, prefs.upcomingDays));
  return events.filter((ev) => {
    if (ev.status === 'done') return false;
    if (ev.date > limitDate && ev.status !== 'overdue') return false;
    if (ev.kind === 'salary') return prefs.salaryAlerts;
    if (ev.kind === 'card_due') return prefs.cardAlerts;
    if (ev.kind === 'debt_owe' || ev.kind === 'debt_owed') return prefs.debtAlerts;
    return prefs.billAlerts;
  });
}
