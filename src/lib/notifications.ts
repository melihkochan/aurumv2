import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { CalendarEvent } from '@/domain/calendar';
import { parseISO } from '@/domain/dates';
import type { ISODate, ReminderPrefs } from '@/domain/types';

const ANDROID_CHANNEL_ID = 'aurum-reminders';
const CALENDAR_EVENT_TAG = 'aurum-calendar-reminder';

let configured = false;

export function configureNotifications(): void {
  if (Platform.OS === 'web' || configured) return;
  configured = true;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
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
): Promise<{ ok: boolean; message: string }> {
  if (Platform.OS === 'web') {
    if (typeof Notification !== 'undefined') {
      if (Notification.permission === 'granted') {
        setTimeout(() => {
          new Notification('Aurum Finans Bildirimi', {
            body: 'Örnek hatırlatma: Kredi Kartı son ödeme ve maaş takvimin aktif.',
          });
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
            new Notification('Aurum Finans Bildirimi', {
              body: 'Örnek hatırlatma: Kredi Kartı son ödeme ve maaş takvimin aktif.',
            });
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
      title: 'Aurum Finans Hatırlatma',
      body: 'Test bildirimi başarılı! Maaş, kira, kart ve borç vadelerin zamanında bildirilecek.',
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

export async function syncCalendarNotifications(
  events: readonly CalendarEvent[],
  today: ISODate,
  prefs: ReminderPrefs,
): Promise<{ scheduled: number; granted: boolean }> {
  if (Platform.OS === 'web') {
    return { scheduled: 0, granted: false };
  }

  const granted = await requestNotificationPermission();
  if (!granted) return { scheduled: 0, granted: false };

  const existing = await Notifications.getAllScheduledNotificationsAsync();
  for (const item of existing) {
    const tag = (item.content.data as { type?: string } | undefined)?.type;
    if (tag === CALENDAR_EVENT_TAG) {
      await Notifications.cancelScheduledNotificationAsync(item.identifier);
    }
  }

  const now = Date.now();
  let scheduled = 0;

  for (const ev of events) {
    if (ev.status === 'done') continue;
    if (ev.kind === 'salary' && !prefs.salaryAlerts) continue;
    if (ev.kind === 'card_due' && !prefs.cardAlerts) continue;
    if ((ev.kind === 'debt_owe' || ev.kind === 'debt_owed') && !prefs.debtAlerts) continue;
    if ((ev.kind === 'rent' || ev.kind === 'bill' || ev.kind === 'subscription' || ev.kind === 'installment') && !prefs.billAlerts) {
      continue;
    }

    const { y, m, d } = parseISO(ev.date >= today ? ev.date : today);
    const triggerDate = new Date(y, m - 1, d, 9, 0, 0);
    if (triggerDate.getTime() <= now + 60_000) continue;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: ev.title,
        body: `${ev.date} · ${ev.subtitle}`,
        sound: true,
        data: { type: CALENDAR_EVENT_TAG, eventId: ev.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
        ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
      },
    });
    scheduled += 1;
    if (scheduled >= 32) break;
  }

  return { scheduled, granted: true };
}
