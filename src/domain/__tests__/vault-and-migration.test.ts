import { describe, expect, it } from 'vitest';
import {
  buildDocumentStoragePath,
  filterDocuments,
  formatFileSize,
  hasDuplicateDocument,
  isImageDocument,
  isOwnedStoragePath,
  isPdfDocument,
  MAX_DOCUMENT_BYTES,
  sanitizeFileName,
  validateDocumentFile,
} from '@/domain/documents';
import { todayISO } from '@/domain/dates';
import { summarizeLocalData, validateLocalDataForMigration } from '@/domain/migrationValidation';
import { buildFinancialReportHtml } from '@/domain/reportHtml';
import { createAurumStore } from '@/store/createAurumStore';

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

describe('Document Vault, Isolation, Retry, Account Edit & PDF Reports', () => {
  it('belge doğrular, arama/tür/kategori filtresi uygular ve base64 saklamaz', () => {
    expect(
      validateDocumentFile({
        fileName: 'dev.pdf',
        mimeType: 'application/pdf',
        sizeBytes: MAX_DOCUMENT_BYTES + 1,
      }).valid,
    ).toBe(false);
    expect(
      validateDocumentFile({
        fileName: 'script.exe',
        mimeType: 'application/x-msdownload',
        sizeBytes: 1200,
      }).valid,
    ).toBe(false);
    expect(
      validateDocumentFile({
        fileName: 'fis.png',
        mimeType: 'image/png',
        sizeBytes: 12_400,
      }).valid,
    ).toBe(true);

    const store = createAurumStore(memoryStorage());
    const tx = store.getState().addTransaction({
      kind: 'income',
      amountMinor: 5_770_000,
      grossMinor: 7_500_000,
      accountId: 'acc_bank',
      categoryId: 'salary',
      note: 'Aralık Maaşı',
      occurredOn: todayISO(),
    });

    const pdfDoc = store.getState().addDocument({
      title: 'Aralık Bordrosu',
      fileName: 'bordro-aralik.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 245_760,
      category: 'salary_slip',
      transactionId: tx.id,
      localUri: 'data:application/pdf;base64,JVBERi0xLjQK',
      syncStatus: 'local',
    });

    const imgDoc = store.getState().addDocument({
      title: 'Ek Dekont Görseli',
      fileName: 'dekont.png',
      mimeType: 'image/png',
      sizeBytes: 85_000,
      category: 'receipt',
      transactionId: tx.id,
      localUri: 'idb://img_1',
      syncStatus: 'local',
    });

    // Guard: data: URI kesinlikle store içinde tutulmaz
    expect(pdfDoc.localUri).toBeUndefined();
    expect(imgDoc.localUri).toBe('idb://img_1');
    expect(isPdfDocument(pdfDoc.mimeType, pdfDoc.fileName)).toBe(true);
    expect(isImageDocument(imgDoc.mimeType, imgDoc.fileName)).toBe(true);
    expect(formatFileSize(pdfDoc.sizeBytes)).toBe('240 KB');

    const docs = store.getState().documents;
    // Çoklu ek + PDF / Görsel filtresi
    expect(filterDocuments(docs, { transactionId: tx.id })).toHaveLength(2);
    expect(filterDocuments(docs, { fileType: 'pdf' })).toHaveLength(1);
    expect(filterDocuments(docs, { fileType: 'image' })).toHaveLength(1);
    expect(hasDuplicateDocument(docs, 'bordro-aralik.pdf', 245_760, tx.id)).toBe(true);

    // Bir eki silerken diğeri işlem üzerinde kalmalı
    store.getState().deleteDocument(imgDoc.id);
    expect(filterDocuments(store.getState().documents, { transactionId: tx.id })).toHaveLength(1);

    // İşlem silinince kalan belge kasada korunur, yalnızca bağlantı kopar
    store.getState().deleteTransaction(tx.id);
    expect(store.getState().documents).toHaveLength(1);
    expect(store.getState().documents[0]!.transactionId).toBeUndefined();
  });

  it('kullanıcı izolasyonlu storage path üretir ve başarısız yüklemede tekrar deneme durumunu korur', () => {
    const p = buildDocumentStoragePath('user-123', 'doc-abc', 'Maaş Bordro (2026).pdf');
    expect(p).toBe('user-123/documents/doc-abc/Maa_Bordro_2026_.pdf');
    expect(isOwnedStoragePath(p, 'user-123')).toBe(true);
    expect(isOwnedStoragePath(p, 'other-user')).toBe(false);
    expect(isOwnedStoragePath('user-123/documents/../other/a.pdf', 'user-123')).toBe(false);

    const store = createAurumStore(memoryStorage());
    const doc = store.getState().addDocument({
      title: 'Fatura',
      fileName: 'fatura.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 12_000,
      category: 'invoice',
      localUri: 'idb://doc_fail',
      syncStatus: 'error',
      uploadError: 'Ağ zaman aşımı',
    });
    expect(store.getState().documents[0]!.syncStatus).toBe('error');

    // Retry sonrası başarılı senkronizasyon güncellemesi yerel kaydı korur
    store.getState().updateDocument(doc.id, {
      syncStatus: 'synced',
      storagePath: buildDocumentStoragePath('user-123', doc.id, doc.fileName),
      uploadError: undefined,
    });
    expect(store.getState().documents[0]!.syncStatus).toBe('synced');
    expect(store.getState().documents[0]!.uploadError).toBeUndefined();
  });

  it('hesap güncelleme, borç vade tarihi ve hedef katkı geçmişini kaydeder', () => {
    const store = createAurumStore(memoryStorage());
    store.getState().updateAccount('acc_bank', { name: 'Garanti Maaş', openingBalanceMinor: 125_000 });
    expect(store.getState().accounts.find((a) => a.id === 'acc_bank')?.name).toBe('Garanti Maaş');

    const debt = store.getState().addDebt({
      direction: 'owe',
      personName: 'Kuyumcu',
      unit: 'gramGold',
      totalAmount: 10,
      dueOn: '2027-03-15',
    });
    expect(store.getState().debts[0]!.dueOn).toBe('2027-03-15');
    expect(debt.id).toBeTruthy();

    const g = store.getState().addGoal({ title: 'Acil Fon', icon: 'ShieldCheck', targetMinor: 1_000_000 });
    store.getState().contributeToGoal(g.id, 300_000, 'İlk yatırım');
    store.getState().contributeToGoal(g.id, -100_000, 'Acil çıkış');

    const s = store.getState();
    expect(s.goals[0]!.savedMinor).toBe(200_000);
    expect(s.goalContributions).toHaveLength(2);
    expect(s.goalContributions[0]!.deltaMinor).toBe(-100_000);
  });

  it('yerel veriyi bulut göçü öncesi doğrular ve özetler', () => {
    const store = createAurumStore(memoryStorage());
    store.getState().loadSample();
    const state = store.getState();

    const summary = summarizeLocalData(state);
    expect(summary.accounts).toBe(3);
    expect(summary.documents).toBe(2);
    expect(summary.totalItems).toBeGreaterThan(15);

    const validation = validateLocalDataForMigration(state);
    expect(validation.valid).toBe(true);
    expect(validation.errors).toHaveLength(0);

    const broken = {
      ...state,
      transactions: [
        ...state.transactions,
        {
          id: 'bad_tx',
          kind: 'expense' as const,
          amountMinor: -50,
          accountId: 'nonexistent',
          occurredOn: todayISO(),
          status: 'done' as const,
          createdAt: new Date().toISOString(),
        },
      ],
    };
    const invalidRes = validateLocalDataForMigration(broken);
    expect(invalidRes.valid).toBe(false);
    expect(invalidRes.errors.length).toBeGreaterThanOrEqual(2);
  });

  it('6 farklı PDF finansal rapor HTML çıktısını Türkçe formatlı üretir', () => {
    const store = createAurumStore(memoryStorage());
    store.getState().loadSample();
    const state = store.getState();
    const today = todayISO();

    const types = [
      'monthly_summary',
      'account_statement',
      'transaction_history',
      'debt_summary',
      'asset_summary',
      'goal_progress',
    ] as const;

    for (const type of types) {
      const html = buildFinancialReportHtml(state, { type, fromDate: '2026-01-01', toDate: today });
      expect(html).toContain('AURUM');
      expect(html).toContain('₺');
      expect(html).toContain('<table');
    }
    expect(sanitizeFileName('Aralık Maaş / Bordro (2026).pdf')).toBe('Aral_k_Maa_Bordro_2026_.pdf');
  });
});
