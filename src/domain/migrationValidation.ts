import type { AurumData } from '@/store/createAurumStore';

export interface MigrationSummary {
  accounts: number;
  transactions: number;
  lots: number;
  recurring: number;
  debts: number;
  goals: number;
  notes: number;
  documents: number;
  totalItems: number;
}

export function summarizeLocalData(data: AurumData): MigrationSummary {
  const accounts = data.accounts.length;
  const transactions = data.transactions.length;
  const lots = data.lots.length;
  const recurring = data.recurring.length;
  const debts = data.debts.length;
  const goals = data.goals.length;
  const notes = data.notes.length;
  const documents = data.documents.length;
  return {
    accounts,
    transactions,
    lots,
    recurring,
    debts,
    goals,
    notes,
    documents,
    totalItems: accounts + transactions + lots + recurring + debts + goals + notes + documents,
  };
}

export function validateLocalDataForMigration(data: AurumData): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const accountIds = new Set(data.accounts.map((a) => a.id));

  for (const acc of data.accounts) {
    if (!acc.id || !acc.name.trim()) errors.push(`Geçersiz hesap kaydı: ${acc.id || 'adsız'}`);
    if (!Number.isInteger(acc.openingBalanceMinor)) {
      errors.push(`Hesap bakiyesi tam sayı kuruş değil: ${acc.name}`);
    }
  }

  for (const tx of data.transactions) {
    if (!tx.id || !Number.isInteger(tx.amountMinor) || tx.amountMinor < 0) {
      errors.push(`Geçersiz işlem tutarı: ${tx.id}`);
    }
    if (!accountIds.has(tx.accountId)) {
      errors.push(`İşlem geçersiz hesaba bağlı (${tx.accountId}): ${tx.note || tx.id}`);
    }
  }

  for (const doc of data.documents) {
    if (doc.localUri?.startsWith('data:')) {
      errors.push(`Belge metadata içinde base64 veri olamaz: ${doc.title}`);
    }
  }

  return { valid: errors.length === 0, errors };
}
