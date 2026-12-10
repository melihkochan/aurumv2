import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { buildCalendarMonth, type CalendarEvent } from '@/domain/calendar';
import { addMonthsKey, monthKey, parseISO, todayISO } from '@/domain/dates';
import { accountBalances } from '@/domain/engine';
import {
  buildScheduledNotificationPlan,
  type PlannedNotification,
} from '@/domain/reminders';
import { shouldSuppressDuplicateNotification } from '@/domain/notificationDedupe';
import type { ISODate, ReminderPrefs } from '@/domain/types';
import { DEFAULT_REMINDERS } from '@/store/createAurumStore';
import { aurumStore } from '@/store/useAurum';

const ANDROID_CHANNEL_ID = 'aurum-reminders';
const REMINDER_TAG = 'aurum-reminder';
const LEGACY_CALENDAR_TAG = 'aurum-calendar-reminder';

let configured = false;
let autoSyncStarted = false;
let syncTimer: ReturnType<typeof setTimeout> | null = null;
let lastPlanKey = '';
let syncChain: Promise<void> = Promise.resolve();

export function configureNotifications(): void {
  if (Platform.OS === 'web' || configured) return;
  configured = true;

  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const content = notification.request.content;
      const data = content.data as { type?: string } | undefined;
      const isLocalScheduled =
        data?.type === 'aurum-live-event' ||
        data?.type === REMINDER_TAG ||
        data?.type === LEGACY_CALENDAR_TAG ||
        data?.type === 'aurum-test';

      if (!isLocalScheduled) {
        const title = typeof content.title === 'string' ? content.title : '';
        const body = typeof content.body === 'string' ? content.body : '';
        if (title && body && shouldSuppressDuplicateNotification(title, body)) {
          return {
            shouldShowBanner: false,
            shouldShowList: false,
            shouldPlaySound: false,
            shouldSetBadge: false,
          };
        }
      }

      return {
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      };
    },
  });
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name: 'Aurum Hatırlatmaları',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 220, 120, 220],
    lightColor: '#D6BD8A',
  });
}

export async function getNotificationPermissionStatus(): Promise<
  'granted' | 'denied' | 'undetermined' | 'web'
> {
  if (Platform.OS === 'web') return 'web';
  const res = await Notifications.getPermissionsAsync();
  if (res.granted) return 'granted';
  return res.canAskAgain === false ? 'denied' : 'undetermined';
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (typeof Notification !== 'undefined') {
      const perm = await Notification.requestPermission();
      return perm === 'granted';
    }
    return false;
  }

  configureNotifications();
  await ensureAndroidChannel();

  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) return true;

  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

export async function sendTestNotification(
  delaySeconds: number = 3,
  preview?: { title: string; body: string },
): Promise<{ ok: boolean; message: string }> {
  const title = preview?.title ?? 'Aurum Finans Hatırlatma';
  const body =
    preview?.body ??
    'Test bildirimi başarılı! Hedef geri sayımların, kart ve borç vadelerin zamanında bildirilecek.';

  if (Platform.OS === 'web') {
    if (typeof Notification !== 'undefined') {
      if (Notification.permission === 'granted') {
        setTimeout(() => {
          new Notification(title, { body });
        }, delaySeconds * 1000);
        return { ok: true, message: `Tarayıcı bildirimi ${delaySeconds} saniye içinde gelecek.` };
      }
      if (Notification.permission !== 'denied') {
        const perm = await Promise.race([
          Notification.requestPermission().catch(() => 'denied' as NotificationPermission),
          new Promise<NotificationPermission>((resolve) => setTimeout(() => resolve('default'), 1500)),
        ]);
        if (perm === 'granted') {
          setTimeout(() => {
            new Notification(title, { body });
          }, delaySeconds * 1000);
          return { ok: true, message: `Tarayıcı bildirimi ${delaySeconds} saniye içinde gelecek.` };
        }
      }
    }
    return { ok: false, message: 'Tarayıcı bildirim izni kapalı; telefonda Expo Go üzerinden test edebilirsin.' };
  }

  const granted = await requestNotificationPermission();
  if (!granted) {
    return { ok: false, message: 'Bildirim izni verilmedi. Telefon ayarlarından bildirimleri açabilirsin.' };
  }

  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: true,
      data: { type: 'aurum-test' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: Math.max(1, delaySeconds),
      repeats: false,
      ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
    },
  });

  return {
    ok: true,
    message: `Test bildirimi ${delaySeconds} saniye sonra telefona düşecek.`,
  };
}

export function syncFinancialNotifications(
  plan: readonly PlannedNotification[],
  opts: { requestPermission?: boolean } = {},
): Promise<{ scheduled: number; granted: boolean }> {
  const run = syncChain.then(
    () => syncFinancialNotificationsInternal(plan, opts),
    () => syncFinancialNotificationsInternal(plan, opts),
  );
  syncChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function syncFinancialNotificationsInternal(
  plan: readonly PlannedNotification[],
  opts: { requestPermission?: boolean } = {},
): Promise<{ scheduled: number; granted: boolean }> {
  if (Platform.OS === 'web') {
    return { scheduled: 0, granted: false };
  }

  const requestPermission = opts.requestPermission !== false;
  let granted = false;

  if (requestPermission) {
    granted = await requestNotificationPermission();
  } else {
    configureNotifications();
    const existingPerm = await Notifications.getPermissionsAsync();
    granted = existingPerm.granted;
    if (granted) await ensureAndroidChannel();
  }

  if (!granted) return { scheduled: 0, granted: false };

  const existing = await Notifications.getAllScheduledNotificationsAsync();
  for (const item of existing) {
    const tag = (item.content.data as { type?: string } | undefined)?.type;
    if (tag === REMINDER_TAG || tag === LEGACY_CALENDAR_TAG) {
      await Notifications.cancelScheduledNotificationAsync(item.identifier);
    }
  }

  const now = Date.now();
  let scheduled = 0;

  for (const n of plan) {
    const { y, m, d } = parseISO(n.triggerDateISO);
    const triggerDate = new Date(y, m - 1, d, n.triggerHour, n.triggerMinute, 0);
    if (triggerDate.getTime() <= now + 60_000) continue;

    await Notifications.scheduleNotificationAsync({
      identifier: `aurum-rem-${n.id}`,
      content: {
        title: n.title,
        body: n.body,
        sound: true,
        data: {
          type: REMINDER_TAG,
          notifId: n.id,
          category: n.category,
          route: n.route,
        },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
        ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
      },
    });
    scheduled += 1;
    if (scheduled >= 48) break;
  }

  return { scheduled, granted: true };
}

/** Geriye dönük uyumluluk için takvim olaylarını da planlayıcıya yönlendirir. */
export async function syncCalendarNotifications(
  events: readonly CalendarEvent[],
  today: ISODate,
  prefs: ReminderPrefs,
): Promise<{ scheduled: number; granted: boolean }> {
  const s = aurumStore.getState();
  const plan = buildScheduledNotificationPlan({
    today,
    prefs,
    calendarEvents: events,
    goals: s.goals,
    hidden: s.profile.hideBalances,
  });
  return syncFinancialNotifications(plan, { requestPermission: true });
}

function buildPlanFromStore(): PlannedNotification[] {
  const s = aurumStore.getState();
  const today = todayISO();
  const prefs = s.profile.reminders ?? DEFAULT_REMINDERS;
  const balances = accountBalances(s.accounts, s.transactions, s.lots, s.debts);

  const m1 = monthKey(today);
  const m2 = addMonthsKey(m1, 1);
  const data1 = buildCalendarMonth(m1, today, {
    recurring: s.recurring,
    accounts: s.accounts,
    balances,
    debts: s.debts,
    prices: s.prices,
    transactions: s.transactions,
  });
  const data2 = buildCalendarMonth(m2, today, {
    recurring: s.recurring,
    accounts: s.accounts,
    balances,
    debts: s.debts,
    prices: s.prices,
    transactions: s.transactions,
  });

  return buildScheduledNotificationPlan({
    today,
    prefs,
    calendarEvents: [...data1.events, ...data2.events],
    goals: s.goals,
    hidden: s.profile.hideBalances,
  });
}

/**
 * İzin zaten verilmişse hedef, borç ve fatura değişikliklerinde yerel bildirimleri sessizce güncel tutar.
 */
export function startNotificationAutoSync(): void {
  if (Platform.OS === 'web' || autoSyncStarted) return;
  autoSyncStarted = true;

  const refreshQuietly = () => {
    const plan = buildPlanFromStore();
    const key = JSON.stringify(plan.map((p) => [p.id, p.triggerDateISO, p.title, p.body]));
    if (key === lastPlanKey) return;
    lastPlanKey = key;
    void syncFinancialNotifications(plan, { requestPermission: false });
  };

  refreshQuietly();

  aurumStore.subscribe(() => {
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncTimer = null;
      refreshQuietly();
    }, 2500);
  });
}
