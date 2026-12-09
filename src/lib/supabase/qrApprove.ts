import { getSupabaseClient } from './client';
import { normalizePairCode, parseQrPayload, type ParsedQrPayload } from '@/domain/qr';

export { normalizePairCode, parseQrPayload, type ParsedQrPayload };

export interface QrPreview {
  found: boolean;
  id?: string;
  pairCode?: string;
  status?: 'pending' | 'approved' | 'claimed' | 'expired';
  deviceLabel?: string;
  expiresAt?: string;
  expired?: boolean;
}

export async function fetchQrPreview(payload: ParsedQrPayload): Promise<QrPreview> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Bulut bağlantısı yapılandırılmadı.');
  const { data, error } = await supabase.rpc('get_qr_login_preview', {
    p_id: payload.id ?? null,
    p_pair_code: payload.code ?? null,
  });
  if (error) throw new Error(error.message);
  const row = (data ?? {}) as {
    found?: boolean;
    id?: string;
    pair_code?: string;
    status?: QrPreview['status'];
    device_label?: string;
    expires_at?: string;
    expired?: boolean;
  };
  return {
    found: Boolean(row.found),
    id: row.id,
    pairCode: row.pair_code,
    status: row.status,
    deviceLabel: row.device_label,
    expiresAt: row.expires_at,
    expired: Boolean(row.expired),
  };
}

export async function approveQrSession(payload: ParsedQrPayload): Promise<{ email?: string; deviceLabel?: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Bulut bağlantısı yapılandırılmadı.');
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) {
    throw new Error('Onaylamak için önce telefonda Aurum Bulut hesabına giriş yapmalısın.');
  }

  const { data, error } = await supabase.functions.invoke('qr-approve', {
    body: {
      id: payload.id,
      pairCode: payload.code,
    },
  });

  if (error) {
    throw new Error(error.message || 'Web oturumu onaylanamadı.');
  }
  const res = (data ?? {}) as { ok?: boolean; error?: string; email?: string; deviceLabel?: string };
  if (!res.ok) {
    throw new Error(res.error || 'Web oturumu onaylanamadı.');
  }
  return { email: res.email, deviceLabel: res.deviceLabel };
}
