import { getSupabaseClient } from './client';
import { rotateMobileDeviceKey } from './devicesAndRooms';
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

interface FunctionErrorInfo {
  status?: number;
  message: string;
}

async function extractFunctionError(error: unknown): Promise<FunctionErrorInfo> {
  const ctx = (
    error as {
      context?: {
        status?: number;
        clone?: () => { json?: () => Promise<unknown>; text?: () => Promise<string> };
        json?: () => Promise<unknown>;
        text?: () => Promise<string>;
      };
    } | null
  )?.context;
  const status = typeof ctx?.status === 'number' ? ctx.status : undefined;
  const fallbackMessage =
    error instanceof Error && error.message ? error.message : 'Web oturumu onaylanamadı.';

  if (ctx) {
    try {
      const res = typeof ctx.clone === 'function' ? ctx.clone() : ctx;
      if (typeof res.json === 'function') {
        const parsed = (await res.json()) as { error?: unknown; message?: unknown; msg?: unknown } | null;
        const msg =
          (typeof parsed?.error === 'string' && parsed.error) ||
          (typeof parsed?.message === 'string' && parsed.message) ||
          (typeof parsed?.msg === 'string' && parsed.msg) ||
          '';
        if (msg) return { status, message: msg };
      }
      if (typeof res.text === 'function') {
        const txt = (await res.text()).trim();
        if (txt) return { status, message: txt };
      }
    } catch {
      // fallback below
    }
  }
  return { status, message: fallbackMessage };
}

export async function approveQrSession(payload: ParsedQrPayload): Promise<{ email?: string; deviceLabel?: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Bulut bağlantısı yapılandırılmadı.');
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!sessionData.session || !accessToken) {
    throw new Error('Onaylamak için önce telefonda Aurum Bulut hesabına giriş yapmalısın.');
  }

  const reqBody = {
    id: payload.id,
    pairCode: payload.code,
  };

  let { data, error } = await supabase.functions.invoke('qr-approve', {
    body: reqBody,
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (error) {
    const info = await extractFunctionError(error);
    if (info.status === 401) {
      const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
      const freshToken = refreshed.session?.access_token;
      if (!refreshErr && freshToken) {
        const retry = await supabase.functions.invoke('qr-approve', {
          body: reqBody,
          headers: { Authorization: `Bearer ${freshToken}` },
        });
        if (!retry.error) {
          data = retry.data;
          error = null;
        } else {
          const retryInfo = await extractFunctionError(retry.error);
          if (retryInfo.status === 401) {
            await rotateMobileDeviceKey();
            await supabase.auth.signOut({ scope: 'local' });
            throw new Error(
              'Mobil oturumun geçersiz veya süresi dolmuş. Ayarlar → Aurum Bulut ekranından tekrar giriş yapıp QR kodunu yeniden okut.',
            );
          }
          throw new Error(retryInfo.message || 'Web oturumu onaylanamadı.');
        }
      } else {
        await rotateMobileDeviceKey();
        await supabase.auth.signOut({ scope: 'local' });
        throw new Error(
          'Mobil oturumun geçersiz veya süresi dolmuş. Ayarlar → Aurum Bulut ekranından tekrar giriş yapıp QR kodunu yeniden okut.',
        );
      }
    } else {
      throw new Error(info.message || 'Web oturumu onaylanamadı.');
    }
  }

  const res = (data ?? {}) as { ok?: boolean; error?: string; email?: string; deviceLabel?: string };
  if (!res.ok) {
    throw new Error(res.error || 'Web oturumu onaylanamadı.');
  }
  return { email: res.email, deviceLabel: res.deviceLabel };
}
