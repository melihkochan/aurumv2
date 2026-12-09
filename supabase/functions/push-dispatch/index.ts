import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonRes(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonRes({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const authHeader = req.headers.get('Authorization') ?? '';

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonRes({ error: 'Server auth configuration missing' }, 500);
  }
  if (!authHeader.startsWith('Bearer ')) {
    return jsonRes({ error: 'Yetkilendirme başlığı eksik.' }, 401);
  }

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await callerClient.auth.getUser();
  if (userErr || !userData.user) {
    return jsonRes({ error: 'Geçersiz oturum.' }, 401);
  }

  const callerId = userData.user.id;

  let body: {
    scope?: 'self' | 'room';
    roomId?: string;
    excludeSelf?: boolean;
    title?: string;
    body?: string;
    category?: string;
    route?: string;
  } = {};
  try {
    body = await req.json();
  } catch {
    return jsonRes({ error: 'Geçersiz istek gövdesi.' }, 400);
  }

  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
  const msgBody = typeof body.body === 'string' ? body.body.trim().slice(0, 300) : '';
  const category = typeof body.category === 'string' ? body.category.trim().slice(0, 40) : 'system';
  const route = typeof body.route === 'string' ? body.route.trim().slice(0, 120) : undefined;
  const scope = body.scope === 'room' ? 'room' : 'self';
  const excludeSelf = Boolean(body.excludeSelf);

  if (!title || !msgBody) {
    return jsonRes({ error: 'Başlık ve içerik gerekli.' }, 400);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey);
  const targetUserIds = new Set<string>();

  if (scope === 'self') {
    targetUserIds.add(callerId);
  } else if (body.roomId) {
    const { data: room } = await admin
      .from('shared_rooms')
      .select('id, owner_id')
      .eq('id', body.roomId)
      .maybeSingle();
    if (!room) {
      return jsonRes({ error: 'Ortak oda bulunamadı.' }, 404);
    }

    const { data: members } = await admin
      .from('shared_room_members')
      .select('user_id, status')
      .eq('room_id', room.id);

    const isOwner = room.owner_id === callerId;
    const isMember = (members ?? []).some((m) => m.user_id === callerId && m.status !== 'rejected');
    if (!isOwner && !isMember) {
      return jsonRes({ error: 'Bu oda için yetkin yok.' }, 403);
    }

    targetUserIds.add(room.owner_id);
    for (const m of members ?? []) {
      if (m.status === 'approved') {
        targetUserIds.add(m.user_id);
      }
    }
    if (excludeSelf) {
      targetUserIds.delete(callerId);
    }
  }

  const recipients = [...targetUserIds];
  if (recipients.length === 0) {
    return jsonRes({ ok: true, sent: 0, eventsInserted: 0 });
  }

  // 1. Insert unified notification_events for each recipient
  const eventRows = recipients.map((uid) => ({
    user_id: uid,
    category,
    title,
    body: msgBody,
    route: route ?? null,
  }));
  await admin.from('notification_events').insert(eventRows);

  // 2. Fetch Expo push tokens and deliver via free Expo Push API
  const { data: tokenRows } = await admin
    .from('push_tokens')
    .select('expo_push_token')
    .in('user_id', recipients);

  const tokens = [...new Set((tokenRows ?? []).map((r) => r.expo_push_token).filter(Boolean))];
  let sentCount = 0;

  if (tokens.length > 0) {
    const messages = tokens.map((to) => ({
      to,
      sound: 'default',
      title,
      body: msgBody,
      data: { category, route: route ?? '/bildirimler' },
    }));

    try {
      const pushRes = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(messages),
      });
      if (pushRes.ok) {
        sentCount = messages.length;
      }
    } catch {
      // Realtime notification_events still delivers immediately inside the app
    }
  }

  return jsonRes({ ok: true, sent: sentCount, eventsInserted: eventRows.length });
});
