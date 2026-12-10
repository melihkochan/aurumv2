export interface NotificationDeduper {
  shouldSuppress(key: string, nowMs?: number, windowMs?: number): boolean;
  clear(): void;
}

function normalizeKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function notificationContentKey(title: string, body: string): string {
  return `${normalizeKey(title)}||${normalizeKey(body)}`;
}

export function createNotificationDeduper(defaultWindowMs = 15_000): NotificationDeduper {
  const seen = new Map<string, number>();

  const prune = (nowMs: number, windowMs: number) => {
    for (const [k, ts] of seen.entries()) {
      if (nowMs - ts >= windowMs) {
        seen.delete(k);
      }
    }
    while (seen.size > 100) {
      const oldest = seen.keys().next().value;
      if (oldest === undefined) break;
      seen.delete(oldest);
    }
  };

  return {
    shouldSuppress(rawKey: string, nowMs = Date.now(), windowMs = defaultWindowMs): boolean {
      const key = normalizeKey(rawKey);
      if (!key) return false;
      prune(nowMs, windowMs);
      const prev = seen.get(key);
      if (prev !== undefined && nowMs - prev < windowMs) {
        return true;
      }
      seen.set(key, nowMs);
      return false;
    },
    clear() {
      seen.clear();
    },
  };
}

const defaultDisplayDeduper = createNotificationDeduper(15_000);
const defaultDispatchDeduper = createNotificationDeduper(10_000);

export function shouldSuppressDuplicateNotification(
  title: string,
  body: string,
  nowMs = Date.now(),
  windowMs = 15_000,
): boolean {
  const key = notificationContentKey(title, body);
  if (key === '||') return false;
  return defaultDisplayDeduper.shouldSuppress(key, nowMs, windowMs);
}

export function shouldSuppressDispatch(
  key: string,
  nowMs = Date.now(),
  windowMs = 10_000,
): boolean {
  return defaultDispatchDeduper.shouldSuppress(key, nowMs, windowMs);
}
