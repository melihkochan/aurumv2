import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { sanitizeFileName } from '@/domain/documents';

const IDB_NAME = 'aurum-vault-blobs';
const IDB_STORE = 'files';

function openBlobDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Tarayıcı dosya deposu kullanılamıyor.'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Dosya deposu açılamadı.'));
  });
}

async function idbPut(key: string, blob: Blob): Promise<void> {
  const db = await openBlobDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Dosya kaydedilemedi.'));
  });
  db.close();
}

async function idbGet(key: string): Promise<Blob | null> {
  const db = await openBlobDb();
  const res = await new Promise<Blob | null>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(key);
    req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error('Dosya okunamadı.'));
  });
  db.close();
  return res;
}

async function idbDelete(key: string): Promise<void> {
  const db = await openBlobDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Dosya silinemedi.'));
  });
  db.close();
}

function getNativeVaultDir(): Directory {
  const dir = new Directory(Paths.document, 'aurum-vault');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export interface LocalFileSaveInput {
  docId: string;
  sourceUri: string;
  fileName: string;
  mimeType: string;
  webFile?: Blob;
}

/**
 * Seçilen dosya içeriğini Zustand/AsyncStorage dışında tutar:
 * - Web: IndexedDB (`idb://<docId>`)
 * - iOS/Android: Expo DocumentDirectory/aurum-vault/
 */
export async function saveBinaryToLocalVault(input: LocalFileSaveInput): Promise<string> {
  if (Platform.OS === 'web') {
    let blob: Blob;
    if (input.webFile) {
      blob = input.webFile;
    } else {
      const resp = await fetch(input.sourceUri);
      blob = await resp.blob();
    }
    await idbPut(input.docId, blob);
    return `idb://${input.docId}`;
  }

  const vaultDir = getNativeVaultDir();
  const safeName = `${input.docId}_${sanitizeFileName(input.fileName)}`;
  const dest = new File(vaultDir, safeName);
  const src = new File(input.sourceUri);
  src.copy(dest);
  return dest.uri;
}

export async function resolveLocalPreviewUri(
  localUri: string | undefined,
): Promise<{ uri: string | null; revoke?: () => void }> {
  if (!localUri) return { uri: null };

  if (Platform.OS === 'web') {
    if (localUri.startsWith('idb://')) {
      const id = localUri.slice('idb://'.length);
      const blob = await idbGet(id);
      if (!blob) return { uri: null };
      const url = URL.createObjectURL(blob);
      return { uri: url, revoke: () => URL.revokeObjectURL(url) };
    }
    return { uri: localUri };
  }

  try {
    const file = new File(localUri);
    return file.exists ? { uri: file.uri } : { uri: null };
  } catch {
    return { uri: null };
  }
}

export async function readBinaryForUpload(localUri: string): Promise<ArrayBuffer> {
  if (Platform.OS === 'web') {
    if (localUri.startsWith('idb://')) {
      const id = localUri.slice('idb://'.length);
      const blob = await idbGet(id);
      if (!blob) throw new Error('Yerel dosya içeriği bulunamadı.');
      return blob.arrayBuffer();
    }
    const resp = await fetch(localUri);
    return resp.arrayBuffer();
  }

  const file = new File(localUri);
  if (!file.exists) throw new Error('Cihazdaki belge dosyası bulunamadı.');
  return file.arrayBuffer();
}

export async function deleteLocalVaultFile(localUri?: string): Promise<void> {
  if (!localUri) return;
  try {
    if (Platform.OS === 'web') {
      if (localUri.startsWith('idb://')) {
        await idbDelete(localUri.slice('idb://'.length));
      }
      return;
    }
    const file = new File(localUri);
    if (file.exists) file.delete();
  } catch {
    // Temizlik başarısız olsa da metadata silme işlemi bloke edilmez.
  }
}
