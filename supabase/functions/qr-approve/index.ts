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
  if (userErr || !userData.user || !userData.user.email) {
    return jsonRes({ error: 'Geçersiz mobil oturum.' }, 401);
  }

  let body: { id?: string; pairCode?: string } = {};
  try {
    body = await req.json();
  } catch {
    return jsonRes({ error: 'Geçersiz istek gövdesi.' }, 400);
  }

  const sessionId = typeof body.id === 'string' ? body.id.trim() : '';
  const pairCode = typeof body.pairCode === 'string' ? body.pairCode.replace(/[^A-Za-z0-9]/g, '').toUpperCase() : '';
  if (!sessionId && !pairCode) {
    return jsonRes({ error: 'QR kimliği veya eşleştirme kodu gerekli.' }, 400);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey);

  let query = admin.from('qr_login_sessions').select('id, status, expires_at, device_label');
  if (sessionId) query = query.eq('id', sessionId);
  else query = query.eq('pair_code', pairCode);

  const { data: qrRow, error: qrErr } = await query.maybeSingle();
  if (qrErr || !qrRow) {
    return jsonRes({ error: 'QR oturumu bulunamadı.' }, 404);
  }
  if (qrRow.status !== 'pending') {
    return jsonRes({ error: 'Bu QR oturumu zaten kullanılmış veya iptal edilmiş.' }, 409);
  }
  if (new Date(qrRow.expires_at).getTime() <= Date.now()) {
    await admin.from('qr_login_sessions').update({ status: 'expired' }).eq('id', qrRow.id);
    return jsonRes({ error: 'QR kodunun süresi dolmuş. Web ekranından yeni kod oluştur.' }, 410);
  }

  const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email: userData.user.email,
  });

  const hashedToken = linkData?.properties?.hashed_token;
  if (linkErr || !hashedToken) {
    return jsonRes({ error: linkErr?.message ?? 'Web oturum anahtarı üretilemedi.' }, 500);
  }

  const { data: updated, error: updErr } = await admin
    .from('qr_login_sessions')
    .update({
      status: 'approved',
      approved_by: userData.user.id,
      token_hash: hashedToken,
    })
    .eq('id', qrRow.id)
    .eq('status', 'pending')
    .select('id, device_label')
    .maybeSingle();

  if (updErr || !updated) {
    return jsonRes({ error: 'QR oturumu onaylanamadı. Tekrar dene.' }, 409);
  }

  return jsonRes({
    ok: true,
    email: userData.user.email,
    deviceLabel: updated.device_label,
  });
});
