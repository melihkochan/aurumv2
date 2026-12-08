import { describe, expect, it } from 'vitest';
import {
  buildGoalReminders,
  buildSampleTestNotification,
  buildScheduledNotificationPlan,
  formatCountdownTR,
} from '../reminders';
import type { CalendarEvent } from '../calendar';
import type { Goal, ReminderPrefs } from '../types';

const DEFAULT_PREFS: ReminderPrefs = {
  upcomingDays: 7,
  salaryAlerts: true,
  billAlerts: true,
  debtAlerts: true,
  cardAlerts: true,
  goalAlerts: true,
};

describe('Smart Financial Reminders Engine', () => {
  it('formats Turkish day/month/year countdowns cleanly', () => {
    expect(formatCountdownTR('2026-12-08', '2026-12-05')).toEqual({
      daysLeft: -3,
      overdue: true,
      label: '3 gün geçti',
    });
    expect(formatCountdownTR('2026-12-08', '2026-12-08')).toEqual({
      daysLeft: 0,
      overdue: false,
      label: 'Bugün',
    });
    expect(formatCountdownTR('2026-12-08', '2026-12-09')).toEqual({
      daysLeft: 1,
      overdue: false,
      label: 'Yarın',
    });
    expect(formatCountdownTR('2026-12-08', '2026-12-20')).toEqual({
      daysLeft: 12,
      overdue: false,
      label: '12 gün kaldı',
    });
    expect(formatCountdownTR('2026-12-08', '2027-02-20')).toEqual({
      daysLeft: 74,
      overdue: false,
      label: '2 ay 14 gün kaldı',
    });
    expect(formatCountdownTR('2026-12-08', '2028-02-10')).toEqual({
      daysLeft: 429,
      overdue: false,
      label: '1 yıl 2 ay kaldı',
    });
  });

  it('builds goal countdown alerts sorted by urgency and respects hidden balance flag', () => {
    const goals: Goal[] = [
      {
        id: 'g_done',
        title: 'Biten Hedef',
        icon: 'Check',
        targetMinor: 100_000,
        savedMinor: 100_000,
        targetOn: '2026-12-20',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'g_tatil',
        title: 'Tatil',
        icon: 'Plane',
        targetMinor: 3_000_000,
        savedMinor: 1_200_000,
        targetOn: '2027-06-15',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'g_kasko',
        title: 'Kasko',
        icon: 'ShieldCheck',
        targetMinor: 2_000_000,
        savedMinor: 1_000_000,
        targetOn: '2026-12-18',
        createdAt: '2026-01-01T00:00:00Z',
      },
    ];

    const items = buildGoalReminders(goals, '2026-12-08');
    expect(items.map((x) => x.goal.id)).toEqual(['g_kasko', 'g_tatil']);
    expect(items[0]!.headline).toBe('Kasko hedefine 10 gün kaldı');
    expect(items[1]!.headline).toContain('Tatil hedefine ');
    expect(items[1]!.detail).toContain('₺18.000');

    const masked = buildGoalReminders(goals, '2026-12-08', { hidden: true });
    expect(masked[0]!.detail).toContain('••••');
    expect(masked[0]!.detail).not.toContain('₺');
  });

  it('schedules debt, card, bill, and goal notifications without duplicates and obeys prefs', () => {
    const calendarEvents: CalendarEvent[] = [
      {
        id: 'cal:debt:d1',
        kind: 'debt_owe',
        date: '2026-12-15',
        title: 'Abim · Borç vadesi',
        subtitle: 'Kalan: 5 Çeyrek',
        amountMinor: 5_000_000,
        direction: 'out',
        status: 'upcoming',
        debtId: 'd1',
      },
      {
        id: 'cal:card:c1:2026-12-20',
        kind: 'card_due',
        date: '2026-12-20',
        title: 'Kredi Kartı son ödeme',
        subtitle: 'Güncel dönem borcu',
        amountMinor: 1_250_000,
        direction: 'out',
        status: 'upcoming',
        accountId: 'c1',
      },
    ];
    const goals: Goal[] = [
      {
        id: 'g_phone',
        title: 'Yeni telefon',
        icon: 'Smartphone',
        targetMinor: 5_000_000,
        savedMinor: 1_000_000,
        targetOn: '2027-02-20',
        createdAt: '2026-01-01T00:00:00Z',
      },
    ];

    const plan = buildScheduledNotificationPlan({
      today: '2026-12-08',
      prefs: DEFAULT_PREFS,
      calendarEvents,
      goals,
    });

    expect(plan.some((p) => p.title === 'Abim borcuna 3 gün kaldı')).toBe(true);
    expect(plan.some((p) => p.title === 'Kredi Kartı son ödemene 3 gün kaldı')).toBe(true);
    expect(plan.some((p) => p.category === 'goal' && p.title.includes('Yeni telefon hedefine'))).toBe(true);

    const noGoalsPlan = buildScheduledNotificationPlan({
      today: '2026-12-08',
      prefs: { ...DEFAULT_PREFS, goalAlerts: false },
      calendarEvents,
      goals,
    });
    expect(noGoalsPlan.some((p) => p.category === 'goal')).toBe(false);

    const sample = buildSampleTestNotification({ today: '2026-12-08', calendarEvents, goals });
    expect(sample.title).toContain('Yeni telefon hedefine');
    expect(sample.body).toContain('Ayda');
  });
});
