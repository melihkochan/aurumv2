import type { DocumentCategory, VaultDocument } from './types';

export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024; // 20 MB

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
] as const;

export const DOCUMENT_CATEGORIES: ReadonlyArray<{
  key: DocumentCategory;
  label: string;
  short: string;
  icon: string;
}> = [
  { key: 'salary_slip', label: 'Maaş Bordrosu', short: 'Bordro', icon: 'Banknote' },
  { key: 'bank_statement', label: 'Banka Ekstresi', short: 'Ekstre', icon: 'Landmark' },
  { key: 'receipt', label: 'Fiş / Makbuz', short: 'Fiş', icon: 'ShoppingCart' },
  { key: 'invoice', label: 'Fatura', short: 'Fatura', icon: 'Zap' },
  { key: 'rent_agreement', label: 'Kira Sözleşmesi', short: 'Kira', icon: 'Home' },
  { key: 'contract', label: 'Sözleşme', short: 'Sözleşme', icon: 'FileText' },
  { key: 'tax', label: 'Vergi Belgesi', short: 'Vergi', icon: 'ShieldCheck' },
  { key: 'insurance', label: 'Sigorta Poliçesi', short: 'Sigorta', icon: 'HeartPulse' },
  { key: 'other', label: 'Diğer', short: 'Diğer', icon: 'FileText' },
];

export function documentCategoryMeta(cat: DocumentCategory) {
  return DOCUMENT_CATEGORIES.find((c) => c.key === cat) ?? DOCUMENT_CATEGORIES[DOCUMENT_CATEGORIES.length - 1]!;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1).replace('.', ',')} MB`;
}

export function isPdfDocument(mimeType: string, fileName: string): boolean {
  const m = mimeType.toLowerCase();
  const n = fileName.toLowerCase();
  return m.includes('pdf') || n.endsWith('.pdf');
}

export function isImageDocument(mimeType: string, fileName: string): boolean {
  const m = mimeType.toLowerCase();
  const n = fileName.toLowerCase();
  return (
    m.startsWith('image/') ||
    n.endsWith('.png') ||
    n.endsWith('.jpg') ||
    n.endsWith('.jpeg') ||
    n.endsWith('.webp') ||
    n.endsWith('.heic')
  );
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_') || 'belge';
}

export function validateDocumentFile(input: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}): { valid: boolean; error?: string } {
  if (!input.fileName.trim()) {
    return { valid: false, error: 'Dosya adı geçersiz.' };
  }
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes < 0 || input.sizeBytes > MAX_DOCUMENT_BYTES) {
    return { valid: false, error: 'Dosya boyutu 20 MB sınırını aşıyor.' };
  }
  const mime = input.mimeType.trim().toLowerCase();
  const allowedByMime = (ALLOWED_DOCUMENT_MIME_TYPES as readonly string[]).includes(mime);
  const allowedByExt = isPdfDocument(mime, input.fileName) || isImageDocument(mime, input.fileName);
  if (!allowedByMime && !allowedByExt) {
    return { valid: false, error: 'Yalnızca PDF ve görsel (JPG, PNG, WEBP, HEIC) yüklenebilir.' };
  }
  return { valid: true };
}

export function buildDocumentStoragePath(userId: string, docId: string, fileName: string): string {
  const cleanUser = userId.replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanDoc = docId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `${cleanUser}/documents/${cleanDoc}/${sanitizeFileName(fileName)}`;
}

export function isOwnedStoragePath(storagePath: string, userId: string): boolean {
  if (!storagePath || !userId || storagePath.includes('..')) return false;
  return storagePath.startsWith(`${userId}/documents/`);
}

export type DocumentFileFilter = 'all' | 'pdf' | 'image';

export function filterDocuments(
  docs: readonly VaultDocument[],
  opts: {
    query?: string;
    category?: DocumentCategory | 'all';
    fileType?: DocumentFileFilter;
    transactionId?: string;
  } = {},
): VaultDocument[] {
  const q = (opts.query ?? '').trim().toLocaleLowerCase('tr-TR');
  return docs
    .filter((d) => {
      if (opts.category && opts.category !== 'all' && d.category !== opts.category) return false;
      if (opts.fileType === 'pdf' && !isPdfDocument(d.mimeType, d.fileName)) return false;
      if (opts.fileType === 'image' && (!isImageDocument(d.mimeType, d.fileName) || isPdfDocument(d.mimeType, d.fileName))) {
        return false;
      }
      if (opts.transactionId && d.transactionId !== opts.transactionId) return false;
      if (!q) return true;
      const catLabel = documentCategoryMeta(d.category).label.toLocaleLowerCase('tr-TR');
      return (
        d.title.toLocaleLowerCase('tr-TR').includes(q) ||
        d.fileName.toLocaleLowerCase('tr-TR').includes(q) ||
        catLabel.includes(q)
      );
    })
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export function hasDuplicateDocument(
  docs: readonly VaultDocument[],
  fileName: string,
  sizeBytes: number,
  transactionId?: string,
): boolean {
  const targetName = fileName.trim().toLowerCase();
  return docs.some(
    (d) =>
      d.fileName.trim().toLowerCase() === targetName &&
      d.sizeBytes === sizeBytes &&
      (transactionId ? d.transactionId === transactionId : !d.transactionId),
  );
}
