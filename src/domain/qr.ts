export interface ParsedQrPayload {
  id?: string;
  code?: string;
}

export function normalizePairCode(raw: string): string {
  return raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

export function parseQrPayload(raw: string): ParsedQrPayload | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.toLowerCase().startsWith('aurum://qr-login')) {
    const queryStart = trimmed.indexOf('?');
    if (queryStart >= 0) {
      const qs = new URLSearchParams(trimmed.slice(queryStart + 1));
      const id = qs.get('id')?.trim() || undefined;
      const code = qs.get('code') ? normalizePairCode(qs.get('code')!) : undefined;
      if (id || code) return { id, code };
    }
  }

  const compact = normalizePairCode(trimmed);
  if (/^[A-Z0-9]{8}$/.test(compact)) {
    return { code: compact };
  }
  return null;
}
