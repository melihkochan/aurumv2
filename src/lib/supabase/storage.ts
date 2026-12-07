import {
  buildDocumentStoragePath,
  isOwnedStoragePath,
  validateDocumentFile,
} from '@/domain/documents';
import { readBinaryForUpload } from '@/lib/fileStorage';
import { aurumStore } from '@/store/useAurum';
import { getSupabaseClient } from './client';

export const PRIVATE_BUCKET = 'aurum-documents';
const SIGNED_URL_TTL_SECONDS = 120;

export { buildDocumentStoragePath, isOwnedStoragePath };

export interface UploadPrivateDocOptions {
  userId: string;
  docId: string;
  fileName: string;
  mimeType: string;
  sizeBytes?: number;
  localUri: string;
  signal?: AbortSignal;
  onProgress?: (pct: number) => void;
}

export async function uploadPrivateDocument(opts: UploadPrivateDocOptions): Promise<string> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase yapılandırması bulunamadı.');
  if (opts.signal?.aborted) throw new Error('Yükleme kullanıcı tarafından iptal edildi.');

  const check = validateDocumentFile({
    fileName: opts.fileName,
    mimeType: opts.mimeType,
    sizeBytes: opts.sizeBytes ?? 0,
  });
  if (!check.valid) throw new Error(check.error ?? 'Geçersiz belge dosyası.');

  const path = buildDocumentStoragePath(opts.userId, opts.docId, opts.fileName);
  opts.onProgress?.(0.35);
  const buffer = await readBinaryForUpload(opts.localUri);
  if (opts.signal?.aborted) throw new Error('Yükleme kullanıcı tarafından iptal edildi.');

  opts.onProgress?.(0.75);
  const { error } = await supabase.storage.from(PRIVATE_BUCKET).upload(path, buffer, {
    contentType: opts.mimeType || 'application/octet-stream',
    upsert: true,
  });
  if (error) throw new Error(error.message);
  opts.onProgress?.(1);
  return path;
}

export async function retryDocumentUpload(docId: string, userId: string): Promise<boolean> {
  const doc = aurumStore.getState().documents.find((d) => d.id === docId);
  if (!doc || !doc.localUri) return false;

  aurumStore.getState().updateDocument(docId, {
    syncStatus: 'uploading',
    uploadError: undefined,
  });

  try {
    const storagePath = await uploadPrivateDocument({
      userId,
      docId: doc.id,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
      localUri: doc.localUri,
    });
    aurumStore.getState().updateDocument(docId, {
      storagePath,
      syncStatus: 'synced',
      uploadError: undefined,
    });
    return true;
  } catch (err) {
    aurumStore.getState().updateDocument(docId, {
      syncStatus: 'error',
      uploadError: err instanceof Error ? err.message : 'Bulut yüklemesi başarısız oldu.',
    });
    return false;
  }
}

export async function getSignedDocumentUrl(storagePath: string, userId?: string): Promise<string> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase yapılandırması bulunamadı.');
  if (userId && !isOwnedStoragePath(storagePath, userId)) {
    throw new Error('Bu belgeye erişim yetkiniz yok.');
  }

  const { data, error } = await supabase.storage
    .from(PRIVATE_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? 'Kısa ömürlü güvenli bağlantı oluşturulamadı.');
  }
  return data.signedUrl;
}

export async function deletePrivateDocument(storagePath: string, userId?: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  if (userId && !isOwnedStoragePath(storagePath, userId)) {
    throw new Error('Bu belgeyi silme yetkiniz yok.');
  }
  const { error } = await supabase.storage.from(PRIVATE_BUCKET).remove([storagePath]);
  if (error) throw new Error(error.message);
}
