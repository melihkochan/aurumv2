import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import {
  applyCloudSnapshotToLocal,
  computeSyncFingerprint,
  isLocalDataPristine,
  mergeCloudAndLocalData,
} from '@/domain/cloudSync';
import { extractAurumData, stripSampleData } from '@/store/createAurumStore';
import { aurumStore } from '@/store/useAurum';
import { getSupabaseClient } from './client';
import { heartbeatMobileDevice, rotateMobileDeviceKey } from './devicesAndRooms';
import { pullCloudSnapshot, pushLocalSnapshotToCloud } from './sync';

const PENDING_SYNC_KEY = 'aurum-pending-sync-v1';
const DEBOUNCE_MS = 1500;
const PULL_MIN_INTERVAL_MS = 30_000;

export type AutoSyncStatus = 'local-only' | 'ready' | 'syncing' | 'synced' | 'offline' | 'error';

export interface AutoSyncReport {
  syncStatus?: AutoSyncStatus;
  pendingChanges?: boolean;
  lastSyncedAt?: string | null;
  error?: string | null;
  info?: string | null;
}

let stateHandler: ((patch: AutoSyncReport) => void) | null = null;
let activeUserId: string | null = null;
let bootstrappedUserId: string | null = null;
let lastObservedFingerprint: string | null = null;
let lastSyncedFingerprint: string | null = null;
let lastPullAtMs = 0;
let pendingChangesFlag = false;
let suppressLocalSync = false;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let inFlightPromise: Promise<boolean> | null = null;
let rerunPushRequested = false;
let listenersStarted = false;

export function setSyncStateHandler(handler: (patch: AutoSyncReport) => void) {
  stateHandler = handler;
}

function report(patch: AutoSyncReport) {
  stateHandler?.(patch);
}

async function setPendingFlag(val: boolean): Promise<void> {
  pendingChangesFlag = val;
  report({ pendingChanges: val });
  try {
    if (val) await AsyncStorage.setItem(PENDING_SYNC_KEY, '1');
    else await AsyncStorage.removeItem(PENDING_SYNC_KEY);
  } catch {
    // ignore storage errors for transient flag
  }
}

async function readPendingFlag(): Promise<boolean> {
  if (pendingChangesFlag) return true;
  try {
    const raw = await AsyncStorage.getItem(PENDING_SYNC_KEY);
    pendingChangesFlag = raw === '1';
  } catch {
    pendingChangesFlag = false;
  }
  return pendingChangesFlag;
}

function isLikelyNetworkError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('network') ||
    msg.includes('fetch') ||
    msg.includes('offline') ||
    msg.includes('timeout') ||
    msg.includes('failed to fetch')
  );
}

function clearDebounce() {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}

function scheduleDebouncedPush() {
  if (!activeUserId || bootstrappedUserId !== activeUserId) return;
  clearDebounce();
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void pushNow(true);
  }, DEBOUNCE_MS);
}

function applyWithGuard(nextData: ReturnType<typeof extractAurumData>) {
  suppressLocalSync = true;
  try {
    aurumStore.getState().hydrateFromCloud(nextData);
    lastObservedFingerprint = computeSyncFingerprint(nextData);
  } finally {
    suppressLocalSync = false;
  }
}

function markUploadedDocWithGuard(docId: string, storagePath: string) {
  suppressLocalSync = true;
  try {
    aurumStore.getState().updateDocument(docId, {
      storagePath,
      syncStatus: 'synced',
      uploadError: undefined,
    });
    lastObservedFingerprint = computeSyncFingerprint(extractAurumData(aurumStore.getState()));
  } finally {
    suppressLocalSync = false;
  }
}

async function pushNow(pruneDeleted = true): Promise<boolean> {
  const userId = activeUserId;
  const supabase = getSupabaseClient();
  if (!userId || !supabase || bootstrappedUserId !== userId) return false;

  if (inFlightPromise) {
    rerunPushRequested = true;
    return inFlightPromise;
  }

  const run = (async (): Promise<boolean> => {
    report({ syncStatus: 'syncing', error: null });
    try {
      const snapshot = extractAurumData(aurumStore.getState());
      const fp = computeSyncFingerprint(snapshot);
      await pushLocalSnapshotToCloud(snapshot, userId, supabase, {
        pruneDeleted,
        onDocumentUploaded: markUploadedDocWithGuard,
      });
      const updatedFp = computeSyncFingerprint(extractAurumData(aurumStore.getState()));
      lastSyncedFingerprint = updatedFp || fp;
      lastObservedFingerprint = lastSyncedFingerprint;
      lastPullAtMs = Date.now();
      await setPendingFlag(false);
      report({
        syncStatus: 'synced',
        lastSyncedAt: new Date().toISOString(),
        error: null,
      });
      return true;
    } catch (err) {
      await setPendingFlag(true);
      report({
        syncStatus: isLikelyNetworkError(err) ? 'offline' : 'error',
        error: err instanceof Error ? err.message : 'Bulut eşitlemesi başarısız oldu.',
      });
      return false;
    } finally {
      inFlightPromise = null;
      if (rerunPushRequested) {
        rerunPushRequested = false;
        if (activeUserId === userId) {
          void pushNow(true);
        }
      }
    }
  })();

  inFlightPromise = run;
  return run;
}

async function pullLatestInternal(): Promise<boolean> {
  const userId = activeUserId;
  const supabase = getSupabaseClient();
  if (!userId || !supabase) return false;

  if (inFlightPromise) return inFlightPromise;

  const run = (async (): Promise<boolean> => {
    report({ syncStatus: 'syncing', error: null });
    try {
      const cloud = await pullCloudSnapshot(userId, supabase);
      lastPullAtMs = Date.now();
      if (cloud.hasData) {
        const local = extractAurumData(aurumStore.getState());
        const next = applyCloudSnapshotToLocal(local, cloud);
        applyWithGuard(next);
        lastSyncedFingerprint = computeSyncFingerprint(next);
      }
      report({
        syncStatus: 'synced',
        lastSyncedAt: new Date().toISOString(),
        error: null,
      });
      return true;
    } catch (err) {
      report({
        syncStatus: isLikelyNetworkError(err) ? 'offline' : 'error',
        error: err instanceof Error ? err.message : 'Buluttan veriler çekilemedi.',
      });
      return false;
    } finally {
      inFlightPromise = null;
    }
  })();

  inFlightPromise = run;
  return run;
}

/**
 * Giriş veya açılışta bulut ile cihazı güvenli şekilde eşitler (verileri kayıpsız birleştirir).
 */
export async function bootstrapCloudForUser(userId: string): Promise<boolean> {
  const supabase = getSupabaseClient();
  if (!supabase) return false;

  activeUserId = userId;
  clearDebounce();

  if (bootstrappedUserId === userId && inFlightPromise) {
    return inFlightPromise;
  }

  if (inFlightPromise) {
    await inFlightPromise.catch(() => false);
  }

  const run = (async (): Promise<boolean> => {
    report({ syncStatus: 'syncing', error: null });
    try {
      const hb = await heartbeatMobileDevice(userId);
      if (hb.revoked) {
        await rotateMobileDeviceKey();
        await supabase.auth.signOut({ scope: 'local' });
        report({ syncStatus: 'local-only', info: 'Bu cihazın oturumu uzaktan kapatıldı.' });
        return false;
      }
      const pendingOffline = await readPendingFlag();
      const local = extractAurumData(aurumStore.getState());
      const cloud = await pullCloudSnapshot(userId, supabase);
      const pristine = isLocalDataPristine(local);

      if (!cloud.hasData) {
        // İlk bulut kurulumu: varsa eski demo kayıtlarını temizle ve cihazdaki veriyi buluta yükle
        const cleaned = stripSampleData(local);
        if (computeSyncFingerprint(cleaned) !== computeSyncFingerprint(local)) {
          applyWithGuard(cleaned);
        }
        await pushLocalSnapshotToCloud(cleaned, userId, supabase, {
          pruneDeleted: false,
          onDocumentUploaded: markUploadedDocWithGuard,
        });
      } else if (pristine && !pendingOffline) {
        // Temiz cihaz: buluttaki veriyi uygula ve eski sample_* demo kayıtları varsa buluttan da temizle
        const next = applyCloudSnapshotToLocal(local, cloud);
        const cleaned = stripSampleData(next);
        const hadSampleData = computeSyncFingerprint(cleaned) !== computeSyncFingerprint(next);
        applyWithGuard(cleaned);
        if (hadSampleData) {
          await pushLocalSnapshotToCloud(cleaned, userId, supabase, {
            pruneDeleted: true,
            onDocumentUploaded: markUploadedDocWithGuard,
          });
        }
      } else {
        // İki tarafta da veri var: birleştir, varsa sample_* demo kayıtlarını ayıkla ve gönder
        const merged = mergeCloudAndLocalData(local, cloud);
        const cleaned = stripSampleData(merged);
        const hadSampleData = computeSyncFingerprint(cleaned) !== computeSyncFingerprint(merged);
        applyWithGuard(cleaned);
        await pushLocalSnapshotToCloud(cleaned, userId, supabase, {
          pruneDeleted: hadSampleData,
          onDocumentUploaded: markUploadedDocWithGuard,
        });
      }

      const finalData = extractAurumData(aurumStore.getState());
      const finalFp = computeSyncFingerprint(finalData);
      lastObservedFingerprint = finalFp;
      lastSyncedFingerprint = finalFp;
      bootstrappedUserId = userId;
      lastPullAtMs = Date.now();
      await setPendingFlag(false);

      report({
        syncStatus: 'synced',
        lastSyncedAt: new Date().toISOString(),
        error: null,
      });
      return true;
    } catch (err) {
      report({
        syncStatus: isLikelyNetworkError(err) ? 'offline' : 'error',
        error: err instanceof Error ? err.message : 'Bulut eşitlemesi başlatılamadı.',
      });
      return false;
    } finally {
      inFlightPromise = null;
    }
  })();

  inFlightPromise = run;
  return run;
}

/**
 * Manuel "Şimdi Eşitle" tetikleyicisi.
 */
export async function syncNow(): Promise<boolean> {
  if (!activeUserId) return false;
  const hb = await heartbeatMobileDevice(activeUserId).catch(() => ({ revoked: false }));
  if (hb.revoked) {
    await rotateMobileDeviceKey();
    const supabase = getSupabaseClient();
    if (supabase) await supabase.auth.signOut({ scope: 'local' });
    report({ syncStatus: 'local-only', info: 'Bu cihazın oturumu uzaktan kapatıldı.' });
    return false;
  }
  if (bootstrappedUserId !== activeUserId) {
    return bootstrapCloudForUser(activeUserId);
  }
  const hasPending = (await readPendingFlag()) || lastObservedFingerprint !== lastSyncedFingerprint;
  if (hasPending) {
    clearDebounce();
    return pushNow(true);
  }
  return pullLatestInternal();
}

/**
 * Cihazdaki ve bağlıysa Supabase bulutundaki tüm finansal verileri sıfırlar (profil & kurlar korunur).
 */
export async function wipeAllDataEverywhere(): Promise<boolean> {
  clearDebounce();
  rerunPushRequested = false;

  if (inFlightPromise) {
    await inFlightPromise.catch(() => false);
  }

  suppressLocalSync = true;
  try {
    aurumStore.getState().resetAll();
  } finally {
    suppressLocalSync = false;
  }

  const freshSnapshot = extractAurumData(aurumStore.getState());
  const freshFp = computeSyncFingerprint(freshSnapshot);
  lastObservedFingerprint = freshFp;

  const userId = activeUserId;
  const supabase = getSupabaseClient();
  if (!userId || !supabase) {
    await setPendingFlag(false);
    report({ syncStatus: 'local-only', error: null });
    return true;
  }

  report({ syncStatus: 'syncing', error: null });
  try {
    await pushLocalSnapshotToCloud(freshSnapshot, userId, supabase, { pruneDeleted: true });
    lastSyncedFingerprint = freshFp;
    bootstrappedUserId = userId;
    lastPullAtMs = Date.now();
    await setPendingFlag(false);
    report({
      syncStatus: 'synced',
      lastSyncedAt: new Date().toISOString(),
      error: null,
    });
    return true;
  } catch (err) {
    await setPendingFlag(true);
    report({
      syncStatus: isLikelyNetworkError(err) ? 'offline' : 'error',
      error: err instanceof Error ? err.message : 'Bulut verileri sıfırlanamadı.',
    });
    return false;
  }
}

export function resetAutoSyncSession() {
  clearDebounce();
  activeUserId = null;
  bootstrappedUserId = null;
  lastSyncedFingerprint = null;
  lastPullAtMs = 0;
  rerunPushRequested = false;
  void setPendingFlag(false);
}

/**
 * Uygulama yaşam döngüsü, çevrimiçi olayı ve store değişiklik dinleyicilerini bir kez başlatır.
 */
export function startAutoSyncListeners() {
  if (listenersStarted) return;
  listenersStarted = true;

  lastObservedFingerprint = computeSyncFingerprint(extractAurumData(aurumStore.getState()));
  void readPendingFlag().then((pending) => {
    if (pending) report({ pendingChanges: true });
  });

  aurumStore.subscribe((state) => {
    if (suppressLocalSync) return;
    const fp = computeSyncFingerprint(extractAurumData(state));
    if (fp === lastObservedFingerprint) return;
    lastObservedFingerprint = fp;
    void setPendingFlag(true);
    if (activeUserId && bootstrappedUserId === activeUserId) {
      scheduleDebouncedPush();
    }
  });

  AppState.addEventListener('change', (nextState) => {
    if (!activeUserId) return;
    if (nextState === 'background' || nextState === 'inactive') {
      if (debounceTimer) {
        clearDebounce();
        void pushNow(true);
      }
      return;
    }
    if (nextState === 'active') {
      if (bootstrappedUserId !== activeUserId) {
        void bootstrapCloudForUser(activeUserId);
      } else if (pendingChangesFlag || lastObservedFingerprint !== lastSyncedFingerprint) {
        clearDebounce();
        void pushNow(true);
      } else if (Date.now() - lastPullAtMs > PULL_MIN_INTERVAL_MS) {
        void pullLatestInternal();
      }
    }
  });

  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('online', () => {
      if (!activeUserId) return;
      if (bootstrappedUserId !== activeUserId) {
        void bootstrapCloudForUser(activeUserId);
      } else if (pendingChangesFlag || lastObservedFingerprint !== lastSyncedFingerprint) {
        clearDebounce();
        void pushNow(true);
      }
    });
  }
}
