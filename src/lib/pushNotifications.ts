import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { shouldSuppressDispatch, shouldSuppressDuplicateNotification } from '@/domain/notificationDedupe';
import type { NotificationEvent, PriceAlert, PriceAlertDirection } from '@/domain/priceAlerts';
import type { AssetKey } from '@/domain/types';
import { configureNotifications, requestNotificationPermission } from './notifications';
import { getSupabaseClient } from './supabase/client';
import { getMobileDeviceKey } from './supabase/devicesAndRooms';

const EAS_PROJECT_ID = '44966269-96c5-4d4a-93b0-a334f417e5ac';

function isMissingSchemaError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = err.code ?? '';
  const msg = (err.message ?? '').toLowerCase();
  return (
    code === '42703' ||
    code === '42P01' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

export async function presentInstantNotification(opts: {
  eventId?: string;
  title: string;
  body: string;
  route?: string;
}): Promise<void> {
  if (shouldSuppressDuplicateNotification(opts.title, opts.body)) return;

  if (Platform.OS === 'web') {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(opts.title, { body: opts.body });
    }
    return;
  }

  configureNotifications();
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return;

  await Notifications.scheduleNotificationAsync({
    ...(opts.eventId ? { identifier: `aurum-evt-${opts.eventId}` } : {}),
    content: {
      title: opts.title,
      body: opts.body,
      sound: true,
      data: {
        type: 'aurum-live-event',
        route: opts.route ?? '/bildirimler',
      },
    },
    trigger: null,
  }).catch(() => {});
}

export async function registerExpoPushToken(userId: string): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  try {
    const granted = await requestNotificationPermission();
    if (!granted) return null;

    const tokenRes = await Notifications.getExpoPushTokenAsync({ projectId: EAS_PROJECT_ID });
    const token = tokenRes.data;
    if (!token) return null;

    const deviceKey = await getMobileDeviceKey();
    const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';

    await supabase.from('push_tokens').upsert(
      {
        user_id: userId,
        device_key: deviceKey,
        expo_push_token: token,
        platform,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,device_key' },
    );

    return token;
  } catch {
    return null;
  }
}

export async function dispatchPushEvent(input: {
  scope?: 'self' | 'room';
  roomId?: string;
  excludeSelf?: boolean;
  category: string;
  title: string;
  body: string;
  route?: string;
}): Promise<boolean> {
  const supabase = getSupabaseClient();
  if (!supabase) return false;

  const dedupeKey = `${input.scope ?? 'self'}|${input.roomId ?? ''}|${input.category}|${input.title}|${input.body}`;
  if (shouldSuppressDispatch(dedupeKey)) return true;

  try {
    const { error } = await supabase.functions.invoke('push-dispatch', { body: input });
    if (!error) return true;
  } catch {
    // Fallback to direct own-user event insert below
  }

  if (input.scope !== 'room') {
    try {
      const { data: sess } = await supabase.auth.getUser();
      const uid = sess.user?.id;
      if (!uid) return false;
      const { error: insertErr } = await supabase.from('notification_events').insert({
        user_id: uid,
        category: input.category,
        title: input.title,
        body: input.body,
        route: input.route ?? null,
      });
      return !insertErr;
    } catch {
      return false;
    }
  }
  return false;
}

export async function fetchNotificationEvents(userId: string): Promise<{ supported: boolean; events: NotificationEvent[] }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { supported: false, events: [] };

  const { data, error } = await supabase
    .from('notification_events')
    .select('id, category, title, body, route, read_at, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(30);

  if (isMissingSchemaError(error)) return { supported: false, events: [] };
  if (error) return { supported: true, events: [] };

  return {
    supported: true,
    events: (data ?? []).map((r) => ({
      id: r.id,
      category: r.category,
      title: r.title,
      body: r.body,
      route: r.route ?? undefined,
      readAt: r.read_at ?? undefined,
      createdAt: r.created_at,
    })),
  };
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  await supabase
    .from('notification_events')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('read_at', null);
}

export async function fetchPriceAlerts(userId: string): Promise<{ supported: boolean; alerts: PriceAlert[] }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { supported: false, alerts: [] };

  const { data, error } = await supabase
    .from('price_alerts')
    .select('id, asset_key, direction, target_price_minor, active, triggered_at, note, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (isMissingSchemaError(error)) return { supported: false, alerts: [] };
  if (error) return { supported: true, alerts: [] };

  return {
    supported: true,
    alerts: (data ?? []).map((r) => ({
      id: r.id,
      assetKey: r.asset_key as AssetKey,
      direction: r.direction as PriceAlertDirection,
      targetPriceMinor: Number(r.target_price_minor ?? 0),
      active: Boolean(r.active),
      triggeredAt: r.triggered_at ?? undefined,
      note: r.note ?? undefined,
      createdAt: r.created_at,
    })),
  };
}

export async function createPriceAlert(
  userId: string,
  input: { assetKey: AssetKey; direction: PriceAlertDirection; targetPriceMinor: number; note?: string },
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Bulut bağlantısı yok.');
  const { error } = await supabase.from('price_alerts').insert({
    user_id: userId,
    asset_key: input.assetKey,
    direction: input.direction,
    target_price_minor: input.targetPriceMinor,
    note: input.note?.trim() || null,
    active: true,
  });
  if (error) throw new Error(error.message);
}

export async function togglePriceAlert(userId: string, id: string, active: boolean): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  await supabase
    .from('price_alerts')
    .update({ active, ...(active ? { triggered_at: null } : {}) })
    .eq('user_id', userId)
    .eq('id', id);
}

export async function markPriceAlertTriggered(userId: string, id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  await supabase
    .from('price_alerts')
    .update({ triggered_at: new Date().toISOString(), active: false })
    .eq('user_id', userId)
    .eq('id', id);
}

export async function deletePriceAlert(userId: string, id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  await supabase.from('price_alerts').delete().eq('user_id', userId).eq('id', id);
}

const seenRealtimeEventIds = new Set<string>();
let activeRealtimeChannel: ReturnType<NonNullable<ReturnType<typeof getSupabaseClient>>['channel']> | null = null;

export function startRealtimeNotificationBridge(userId: string): () => void {
  const supabase = getSupabaseClient();
  if (!supabase) return () => {};

  if (activeRealtimeChannel) {
    void supabase.removeChannel(activeRealtimeChannel);
    activeRealtimeChannel = null;
  }

  const ch = supabase
    .channel(`aurum-notif-bridge-${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'notification_events',
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        const row = payload.new as {
          id?: string;
          title?: string;
          body?: string;
          route?: string | null;
        };
        if (!row?.id || seenRealtimeEventIds.has(row.id)) return;
        seenRealtimeEventIds.add(row.id);
        if (seenRealtimeEventIds.size > 200) {
          const oldest = seenRealtimeEventIds.values().next().value;
          if (oldest !== undefined) seenRealtimeEventIds.delete(oldest);
        }
        if (row.title && row.body) {
          void presentInstantNotification({
            eventId: row.id,
            title: row.title,
            body: row.body,
            route: row.route ?? '/bildirimler',
          });
        }
      },
    )
    .subscribe();

  activeRealtimeChannel = ch;

  return () => {
    if (activeRealtimeChannel === ch) {
      activeRealtimeChannel = null;
    }
    void supabase.removeChannel(ch);
  };
}
