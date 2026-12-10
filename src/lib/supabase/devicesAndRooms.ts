import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { sha256Hex } from '@/lib/vaultLock';
import { getSupabaseClient } from './client';

const DEVICE_KEY_STORAGE = 'aurum-mobile-device-key-v1';

export interface ActiveDevice {
  id: string;
  deviceKey: string;
  deviceLabel: string;
  platform: 'web' | 'ios' | 'android';
  lastSeenAt: string;
  revokedAt?: string;
}

export interface SharedRoomMember {
  id: string;
  roomId: string;
  userId: string;
  displayName: string;
  role: 'leader' | 'member';
  status: 'pending' | 'approved' | 'rejected';
  canAddEntries: boolean;
  joinedAt: string;
}

export interface SharedRoomEntry {
  id: string;
  roomId: string;
  authorId: string;
  authorName: string;
  title: string;
  amount: number;
  occurredOn: string;
  note?: string;
  createdAt: string;
}

export interface SharedRoom {
  id: string;
  ownerId: string;
  title: string;
  description?: string;
  unit: string;
  targetAmount: number;
  inviteCode: string;
  hasPasscode: boolean;
  requireApproval: boolean;
  accentColor: string;
  createdAt: string;
  members: SharedRoomMember[];
  entries: SharedRoomEntry[];
}

function isMissingSchemaError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = err.code ?? '';
  const msg = (err.message ?? '').toLowerCase();
  return (
    code === '42703' ||
    code === '42P01' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    code === 'PGRST202' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

function createMobileDeviceKey(): string {
  return `${Platform.OS}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function getMobileDeviceKey(): Promise<string> {
  try {
    let existing = await AsyncStorage.getItem(DEVICE_KEY_STORAGE);
    if (!existing) {
      existing = createMobileDeviceKey();
      await AsyncStorage.setItem(DEVICE_KEY_STORAGE, existing);
    }
    return existing;
  } catch {
    return `${Platform.OS}_device`;
  }
}

export async function rotateMobileDeviceKey(): Promise<string> {
  const fresh = createMobileDeviceKey();
  try {
    await AsyncStorage.setItem(DEVICE_KEY_STORAGE, fresh);
  } catch {
    // ignore storage errors
  }
  return fresh;
}

export async function revokeCurrentMobileDevice(userId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase || !userId) return;
  try {
    const deviceKey = await getMobileDeviceKey();
    await supabase
      .from('active_devices')
      .update({ revoked_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('device_key', deviceKey);
  } catch {
    // non-fatal during sign-out
  }
}

export function getMobileDeviceLabel(): string {
  if (Platform.OS === 'ios') return 'iPhone · Aurum iOS';
  if (Platform.OS === 'android') return 'Android · Aurum Mobil';
  return 'Web · Aurum Mobil';
}

const heartbeatInFlight = new Map<string, Promise<{ revoked: boolean }>>();
const notifiedMobileDeviceKeys = new Set<string>();

export async function heartbeatMobileDevice(userId: string): Promise<{ revoked: boolean }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { revoked: false };

  const deviceKey = await getMobileDeviceKey();
  const cacheKey = `${userId}:${deviceKey}`;
  const inflight = heartbeatInFlight.get(cacheKey);
  if (inflight) return inflight;

  const task = (async (): Promise<{ revoked: boolean }> => {
    const { data: existing, error: selErr } = await supabase
      .from('active_devices')
      .select('id, revoked_at')
      .eq('user_id', userId)
      .eq('device_key', deviceKey)
      .maybeSingle();

    if (isMissingSchemaError(selErr)) return { revoked: false };
    if (existing?.revoked_at) return { revoked: true };

    const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';
    const label = getMobileDeviceLabel();
    await supabase.from('active_devices').upsert(
      {
        user_id: userId,
        device_key: deviceKey,
        device_label: label,
        platform,
        last_seen_at: new Date().toISOString(),
        revoked_at: null,
      },
      { onConflict: 'user_id,device_key' },
    );

    if (!existing && !notifiedMobileDeviceKeys.has(cacheKey)) {
      notifiedMobileDeviceKeys.add(cacheKey);
      void import('@/lib/pushNotifications')
        .then((m) =>
          m.dispatchPushEvent({
            scope: 'self',
            category: 'device',
            title: 'Yeni Cihaz Bağlandı',
            body: `${label} hesabına bağlandı.`,
            route: '/ayarlar',
          }),
        )
        .catch(() => {});
    }

    return { revoked: false };
  })().finally(() => {
    heartbeatInFlight.delete(cacheKey);
  });

  heartbeatInFlight.set(cacheKey, task);
  return task;
}

export async function fetchActiveDevices(userId: string): Promise<ActiveDevice[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('active_devices')
    .select('id, device_key, device_label, platform, last_seen_at, revoked_at')
    .eq('user_id', userId)
    .is('revoked_at', null)
    .order('last_seen_at', { ascending: false });

  if (error || !data) return [];
  return data.map((r) => ({
    id: r.id,
    deviceKey: r.device_key,
    deviceLabel: r.device_label,
    platform: r.platform as 'web' | 'ios' | 'android',
    lastSeenAt: r.last_seen_at,
    revokedAt: r.revoked_at ?? undefined,
  }));
}

export async function revokeActiveDevice(userId: string, id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase
    .from('active_devices')
    .update({ revoked_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('id', id);
  if (error && !isMissingSchemaError(error)) throw new Error(error.message);
}

export async function fetchSharedRooms(): Promise<{ supported: boolean; rooms: SharedRoom[] }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { supported: false, rooms: [] };
  const { data: roomRows, error } = await supabase
    .from('shared_rooms')
    .select('id, owner_id, title, description, unit, target_amount, invite_code, passcode_hash, require_approval, accent_color, created_at')
    .order('created_at', { ascending: false });

  if (isMissingSchemaError(error)) return { supported: false, rooms: [] };
  if (error) throw new Error(error.message);
  if (!roomRows || roomRows.length === 0) return { supported: true, rooms: [] };

  const roomIds = roomRows.map((r) => r.id);
  const [memRes, entRes] = await Promise.all([
    supabase
      .from('shared_room_members')
      .select('id, room_id, user_id, display_name, role, status, can_add_entries, joined_at')
      .in('room_id', roomIds),
    supabase
      .from('shared_room_entries')
      .select('id, room_id, author_id, author_name, title, amount, occurred_on, note, created_at')
      .in('room_id', roomIds)
      .order('occurred_on', { ascending: false }),
  ]);

  const membersByRoom = new Map<string, SharedRoomMember[]>();
  for (const m of memRes.data ?? []) {
    membersByRoom.set(m.room_id, [
      ...(membersByRoom.get(m.room_id) ?? []),
      {
        id: m.id,
        roomId: m.room_id,
        userId: m.user_id,
        displayName: m.display_name,
        role: m.role,
        status: m.status,
        canAddEntries: Boolean(m.can_add_entries),
        joinedAt: m.joined_at,
      },
    ]);
  }

  const entriesByRoom = new Map<string, SharedRoomEntry[]>();
  for (const e of entRes.data ?? []) {
    entriesByRoom.set(e.room_id, [
      ...(entriesByRoom.get(e.room_id) ?? []),
      {
        id: e.id,
        roomId: e.room_id,
        authorId: e.author_id,
        authorName: e.author_name,
        title: e.title,
        amount: Number(e.amount ?? 0),
        occurredOn: e.occurred_on,
        note: e.note ?? undefined,
        createdAt: e.created_at,
      },
    ]);
  }

  return {
    supported: true,
    rooms: roomRows.map((r) => ({
      id: r.id,
      ownerId: r.owner_id,
      title: r.title,
      description: r.description ?? undefined,
      unit: r.unit,
      targetAmount: Number(r.target_amount ?? 0),
      inviteCode: r.invite_code,
      hasPasscode: Boolean(r.passcode_hash),
      requireApproval: Boolean(r.require_approval),
      accentColor: r.accent_color || '#D6BD8A',
      createdAt: r.created_at,
      members: membersByRoom.get(r.id) ?? [],
      entries: entriesByRoom.get(r.id) ?? [],
    })),
  };
}

export async function createSharedRoom(input: {
  ownerId: string;
  ownerName: string;
  title: string;
  description?: string;
  unit: string;
  targetAmount: number;
  passcode?: string;
  requireApproval: boolean;
  accentColor: string;
}): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Bulut bağlantısı yok.');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let inviteCode = '';
  for (let i = 0; i < 6; i++) inviteCode += chars[Math.floor(Math.random() * chars.length)]!;
  const passcodeHash = input.passcode?.trim() ? sha256Hex(input.passcode.trim()) : null;

  const { data: room, error } = await supabase
    .from('shared_rooms')
    .insert({
      owner_id: input.ownerId,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      unit: input.unit,
      target_amount: input.targetAmount,
      invite_code: inviteCode,
      passcode_hash: passcodeHash,
      require_approval: input.requireApproval,
      accent_color: input.accentColor,
    })
    .select('id')
    .single();

  if (error || !room) throw new Error(error?.message ?? 'Ortak oda oluşturulamadı.');

  await supabase.from('shared_room_members').upsert(
    {
      room_id: room.id,
      user_id: input.ownerId,
      display_name: input.ownerName.trim() || 'Lider',
      role: 'leader',
      status: 'approved',
      can_add_entries: true,
    },
    { onConflict: 'room_id,user_id' },
  );
}

export async function joinSharedRoom(input: {
  inviteCode: string;
  passcode?: string;
  displayName: string;
}): Promise<{ ok: boolean; status?: string; error?: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { ok: false, error: 'Bulut bağlantısı yok.' };
  const { data, error } = await supabase.rpc('join_shared_room', {
    p_invite_code: input.inviteCode.trim(),
    p_passcode: input.passcode?.trim() || null,
    p_display_name: input.displayName.trim() || 'Üye',
  });
  if (error) return { ok: false, error: error.message };
  const result = (data ?? { ok: false, error: 'Katılım başarısız.' }) as {
    ok: boolean;
    room_id?: string;
    status?: string;
    error?: string;
  };
  if (result.ok && result.room_id) {
    const label = input.displayName.trim() || 'Yeni üye';
    void import('@/lib/pushNotifications')
      .then((m) =>
        m.dispatchPushEvent({
          scope: 'room',
          roomId: result.room_id,
          excludeSelf: true,
          category: 'shared_room',
          title: 'Ortak Odaya Katılım',
          body:
            result.status === 'pending'
              ? `${label} ortak borç odana katılım onayı bekliyor.`
              : `${label} ortak borç odana katıldı.`,
          route: '/ortak-borclar',
        }),
      )
      .catch(() => {});
  }
  return result;
}

export async function updateSharedRoomMember(
  memberId: string,
  patch: { status?: 'pending' | 'approved' | 'rejected'; canAddEntries?: boolean },
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const payload: Record<string, unknown> = {};
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.canAddEntries !== undefined) payload.can_add_entries = patch.canAddEntries;
  const { error } = await supabase.from('shared_room_members').update(payload).eq('id', memberId);
  if (error) throw new Error(error.message);
}

export async function addSharedRoomEntry(input: {
  roomId: string;
  authorId: string;
  authorName: string;
  title: string;
  amount: number;
  occurredOn: string;
  note?: string;
}): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase.from('shared_room_entries').insert({
    room_id: input.roomId,
    author_id: input.authorId,
    author_name: input.authorName,
    title: input.title.trim(),
    amount: input.amount,
    occurred_on: input.occurredOn,
    note: input.note?.trim() || null,
  });
  if (error) throw new Error(error.message);

  void import('@/lib/pushNotifications')
    .then((m) =>
      m.dispatchPushEvent({
        scope: 'room',
        roomId: input.roomId,
        excludeSelf: true,
        category: 'shared_room',
        title: 'Ortak Borç Hareketi',
        body: `${input.authorName}: ${input.title.trim()} (${input.amount} ₺)`,
        route: '/ortak-borclar',
      }),
    )
    .catch(() => {});
}

export async function deleteSharedRoom(roomId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase.from('shared_rooms').delete().eq('id', roomId);
  if (error) throw new Error(error.message);
}
