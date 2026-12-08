import type { CalendarEvent } from './calendar';
import { addDaysISO, formatDateTR, parseISO } from './dates';
import { goalProgress } from './engine';
import { formatMoney } from './money';
import type { Goal, ISODate, ReminderPrefs } from './types';

export interface CountdownInfo {
  daysLeft: number;
  label: string;
  overdue: boolean;
}

export interface GoalReminderItem {
  goal: Goal;
  targetOn: ISODate;
  countdown: CountdownInfo;
  remainingMinor: number;
  pct: number;
  monthlyNeededMinor?: number;
  headline: string;
  detail: string;
}

export interface PlannedNotification {
  id: string;
  triggerDateISO: ISODate;
  triggerHour: number;
  triggerMinute: number;
  title: string;
  body: string;
  category: 'goal' | 'debt' | 'card' | 'bill' | 'salary';
  route: string;
}

function diffDaysUTC(fromISO: ISODate, toISO: ISODate): number {
  const a = parseISO(fromISO);
  const b = parseISO(toISO);
  return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86_400_000);
}

/**
 * Hedef veya vade tarihine kalan süreyi insancıl Türkçe ifadeye çevirir.
 * Örn: "12 gün kaldı", "2 ay 14 gün kaldı", "Bugün", "Yarın", "3 gün geçti".
 */
export function formatCountdownTR(today: ISODate, targetDate: ISODate): CountdownInfo {
  const daysLeft = diffDaysUTC(today, targetDate);

  if (daysLeft < 0) {
    const abs = Math.abs(daysLeft);
    return {
      daysLeft,
      overdue: true,
      label: `${abs} gün geçti`,
    };
  }
  if (daysLeft === 0) {
    return { daysLeft: 0, overdue: false, label: 'Bugün' };
  }
  if (daysLeft === 1) {
    return { daysLeft: 1, overdue: false, label: 'Yarın' };
  }
  if (daysLeft < 30) {
    return { daysLeft, overdue: false, label: `${daysLeft} gün kaldı` };
  }
  if (daysLeft >= 365) {
    const years = Math.floor(daysLeft / 365);
    const remMonths = Math.floor((daysLeft % 365) / 30);
    return {
      daysLeft,
      overdue: false,
      label: remMonths > 0 ? `${years} yıl ${remMonths} ay kaldı` : `${years} yıl kaldı`,
    };
  }

  const months = Math.floor(daysLeft / 30);
  const remDays = daysLeft % 30;
  return {
    daysLeft,
    overdue: false,
    label: remDays > 0 ? `${months} ay ${remDays} gün kaldı` : `${months} ay kaldı`,
  };
}

/**
 * Bitiş tarihi olan tamamlanmamış hedefler için gün/ay sayaçlı hatırlatmalar üretir.
 */
export function buildGoalReminders(
  goals: readonly Goal[],
  today: ISODate,
  opts: { hidden?: boolean } = {},
): GoalReminderItem[] {
  const hidden = Boolean(opts.hidden);
  const items: GoalReminderItem[] = [];

  for (const goal of goals) {
    if (!goal.targetOn) continue;
    const prog = goalProgress(goal, today);
    if (prog.done) continue;

    const countdown = formatCountdownTR(today, goal.targetOn);
    const pctInt = Math.round(prog.pct * 100);
    const remText = hidden ? '••••' : formatMoney(prog.remainingMinor, { decimals: false });
    const monthlyText =
      prog.monthlyNeededMinor && !countdown.overdue
        ? hidden
          ? '••••'
          : formatMoney(prog.monthlyNeededMinor, { decimals: false })
        : null;

    const headline = countdown.overdue
      ? `${goal.title} hedef tarihi ${countdown.label}`
      : countdown.daysLeft === 0
        ? `${goal.title} hedef günü bugün`
        : `${goal.title} hedefine ${countdown.label}`;

    const detail = monthlyText
      ? `Kalan ${remText} (%${pctInt}) · Ayda ${monthlyText} önerilir`
      : `Kalan ${remText} (%${pctInt})`;

    items.push({
      goal,
      targetOn: goal.targetOn,
      countdown,
      remainingMinor: prog.remainingMinor,
      pct: prog.pct,
      monthlyNeededMinor: prog.monthlyNeededMinor,
      headline,
      detail,
    });
  }

  return items.sort((a, b) => a.countdown.daysLeft - b.countdown.daysLeft);
}

function eventAllowedByPrefs(ev: CalendarEvent, prefs: ReminderPrefs): boolean {
  if (ev.status === 'done') return false;
  if (ev.kind === 'salary') return prefs.salaryAlerts;
  if (ev.kind === 'card_due') return prefs.cardAlerts;
  if (ev.kind === 'debt_owe' || ev.kind === 'debt_owed') return prefs.debtAlerts;
  return prefs.billAlerts;
}

/**
 * Maaş, fatura, kart, borç vadeleri ve hedef geri sayımları için cihaz bildirimi planı oluşturur.
 */
export function buildScheduledNotificationPlan(input: {
  today: ISODate;
  prefs: ReminderPrefs;
  calendarEvents: readonly CalendarEvent[];
  goals: readonly Goal[];
  hidden?: boolean;
}): PlannedNotification[] {
  const { today, prefs, calendarEvents, goals, hidden } = input;
  const map = new Map<string, PlannedNotification>();

  const push = (n: PlannedNotification) => {
    if (n.triggerDateISO < today) return;
    if (!map.has(n.id)) map.set(n.id, n);
  };

  for (const ev of calendarEvents) {
    if (!eventAllowedByPrefs(ev, prefs)) continue;
    const amt = hidden || ev.amountMinor <= 0 ? '' : formatMoney(ev.amountMinor, { decimals: false });

    if (ev.kind === 'debt_owe' || ev.kind === 'debt_owed') {
      const person = ev.title.replace(/\s*·\s*(Borç vadesi|Tahsilat)$/i, '');
      const isOwe = ev.kind === 'debt_owe';
      const dueDate = ev.date >= today ? ev.date : today;

      push({
        id: `notif:due:${ev.id}`,
        triggerDateISO: dueDate,
        triggerHour: 9,
        triggerMinute: 0,
        title: isOwe ? `Borç vadesi · ${person}` : `Tahsilat günü · ${person}`,
        body: isOwe
          ? `${amt ? `${amt} ` : ''}borç ödemen için vade günü (${ev.subtitle}).`
          : `${amt ? `${amt} ` : ''}alacağın için tahsilat vadesi (${ev.subtitle}).`,
        category: 'debt',
        route: '/kasa?tab=debts',
      });

      const warnDate = addDaysISO(ev.date, -3);
      if (ev.date > today && warnDate >= today) {
        const left = formatCountdownTR(warnDate, ev.date);
        push({
          id: `notif:pre:${ev.id}`,
          triggerDateISO: warnDate,
          triggerHour: 10,
          triggerMinute: 0,
          title: isOwe ? `${person} borcuna ${left.label}` : `${person} tahsilatına ${left.label}`,
          body: `${formatDateTR(ev.date)} vadeli ${amt ? `${amt} ` : ''}kayıt yaklaştı.`,
          category: 'debt',
          route: '/kasa?tab=debts',
        });
      }
      continue;
    }

    if (ev.kind === 'card_due') {
      if (ev.date >= today) {
        push({
          id: `notif:due:${ev.id}`,
          triggerDateISO: ev.date,
          triggerHour: 9,
          triggerMinute: 0,
          title: `${ev.title} günü`,
          body: amt ? `Güncel kart borcu ${amt}. Gecikme yaşamamak için kontrol et.` : ev.subtitle,
          category: 'card',
          route: ev.accountId ? `/hesap/${ev.accountId}` : '/kasa',
        });
      }
      const warnDate = addDaysISO(ev.date, -3);
      if (ev.date > today && warnDate >= today) {
        push({
          id: `notif:pre:${ev.id}`,
          triggerDateISO: warnDate,
          triggerHour: 10,
          triggerMinute: 0,
          title: `${ev.title}ne 3 gün kaldı`,
          body: `${formatDateTR(ev.date)} tarihli son ödeme yaklaştı${amt ? ` (${amt})` : ''}.`,
          category: 'card',
          route: ev.accountId ? `/hesap/${ev.accountId}` : '/kasa',
        });
      }
      continue;
    }

    if (ev.kind === 'salary') {
      if (ev.date >= today) {
        push({
          id: `notif:due:${ev.id}`,
          triggerDateISO: ev.date,
          triggerHour: 9,
          triggerMinute: 0,
          title: `${ev.title} günü`,
          body: `${amt ? `${amt} · ` : ''}${ev.subtitle}`,
          category: 'salary',
          route: '/takvim',
        });
      }
      continue;
    }

    // Kira, fatura, abonelik, taksit
    if (ev.date >= today) {
      push({
        id: `notif:due:${ev.id}`,
        triggerDateISO: ev.date,
        triggerHour: 9,
        triggerMinute: 0,
        title: `${ev.title} ödemesi bugün`,
        body: `${amt ? `${amt} · ` : ''}${ev.subtitle}`,
        category: 'bill',
        route: '/takvim',
      });
    }
    const dayBefore = addDaysISO(ev.date, -1);
    if (ev.date > today && dayBefore >= today) {
      push({
        id: `notif:pre:${ev.id}`,
        triggerDateISO: dayBefore,
        triggerHour: 18,
        triggerMinute: 0,
        title: `Yarın ${ev.title} ödemen var`,
        body: `${formatDateTR(ev.date)} · ${amt ? `${amt} · ` : ''}${ev.subtitle}`,
        category: 'bill',
        route: '/takvim',
      });
    }
  }

  if (prefs.goalAlerts !== false) {
    const goalReminders = buildGoalReminders(goals, today, { hidden });
    for (const item of goalReminders) {
      const offsets = [30, 7, 1, 0];
      for (const offset of offsets) {
        const triggerDateISO = addDaysISO(item.targetOn, -offset);
        if (triggerDateISO < today) continue;
        const cd = formatCountdownTR(triggerDateISO, item.targetOn);
        push({
          id: `notif:goal:${item.goal.id}:d${offset}`,
          triggerDateISO,
          triggerHour: 10,
          triggerMinute: 30,
          title: offset === 0 ? `${item.goal.title} hedef günü bugün` : `${item.goal.title} hedefine ${cd.label}`,
          body: item.detail,
          category: 'goal',
          route: '/hedefler',
        });
      }

      if (item.countdown.daysLeft > 30) {
        const checkinDate = addDaysISO(today, 7);
        if (checkinDate < item.targetOn) {
          const cd = formatCountdownTR(checkinDate, item.targetOn);
          push({
            id: `notif:goal:${item.goal.id}:weekly`,
            triggerDateISO: checkinDate,
            triggerHour: 11,
            triggerMinute: 0,
            title: `${item.goal.title} hedefine ${cd.label}`,
            body: item.detail,
            category: 'goal',
            route: '/hedefler',
          });
        }
      }
    }
  }

  return [...map.values()]
    .sort((a, b) => {
      if (a.triggerDateISO !== b.triggerDateISO) return a.triggerDateISO.localeCompare(b.triggerDateISO);
      if (a.triggerHour !== b.triggerHour) return a.triggerHour - b.triggerHour;
      return a.triggerMinute - b.triggerMinute;
    })
    .slice(0, 48);
}

/**
 * Kullanıcının gerçek hedef veya yaklaşan borç/fatura verisinden modern bir test bildirimi önizlemesi üretir.
 */
export function buildSampleTestNotification(input: {
  today: ISODate;
  calendarEvents: readonly CalendarEvent[];
  goals: readonly Goal[];
  hidden?: boolean;
}): { title: string; body: string } {
  const goalReminders = buildGoalReminders(input.goals, input.today, { hidden: input.hidden });
  const firstGoal = goalReminders[0];
  if (firstGoal) {
    return {
      title: `Aurum · ${firstGoal.headline}`,
      body: firstGoal.detail,
    };
  }

  const upcomingEv = input.calendarEvents.find((e) => e.status !== 'done');
  if (upcomingEv) {
    const cd = formatCountdownTR(input.today, upcomingEv.date);
    const amt =
      input.hidden || upcomingEv.amountMinor <= 0
        ? ''
        : ` · ${formatMoney(upcomingEv.amountMinor, { decimals: false })}`;
    return {
      title: `Aurum · ${upcomingEv.title} (${cd.label})`,
      body: `${formatDateTR(upcomingEv.date)}${amt} · ${upcomingEv.subtitle}`,
    };
  }

  return {
    title: 'Aurum Finans Hatırlatma',
    body: 'Örnek uyarı: Hedef geri sayımların, borç vadelerin ve kart ödemelerin zamanında bildirilecek.',
  };
}
