import type { SupabaseClient } from '@supabase/supabase-js';
import {
  summarizeLocalData,
  validateLocalDataForMigration,
  type MigrationSummary,
} from '@/domain/migrationValidation';
import type { AurumData } from '@/store/createAurumStore';
import { uploadPrivateDocument } from './storage';

export { summarizeLocalData, validateLocalDataForMigration, type MigrationSummary };

export interface MigrationResult {
  uploadedRecords: number;
  uploadedFiles: number;
  warnings: string[];
}

/**
 * Yerel veriyi Supabase PostgreSQL + özel bucket'a idempotent olarak aktarır.
 * Hata durumunda yerel veri kesinlikle silinmez.
 */
export async function migrateLocalDataToCloud(
  data: AurumData,
  userId: string,
  supabase: SupabaseClient,
): Promise<MigrationResult> {
  const validation = validateLocalDataForMigration(data);
  if (!validation.valid) {
    throw new Error(validation.errors[0] ?? 'Yerel veri doğrulamadan geçemedi.');
  }

  let uploadedRecords = 0;
  let uploadedFiles = 0;
  const warnings: string[] = [];

  // 1. Profil & Tercihler
  await supabase.from('profiles').upsert(
    { id: userId, display_name: data.profile.name || null },
    { onConflict: 'id' },
  );
  await supabase.from('user_preferences').upsert(
    {
      user_id: userId,
      theme: data.profile.theme,
      hide_balances: data.profile.hideBalances,
    },
    { onConflict: 'user_id' },
  );

  // 2. Hesaplar (client_id -> UUID map)
  const accMap = new Map<string, string>();
  if (data.accounts.length > 0) {
    const { data: rows, error } = await supabase
      .from('accounts')
      .upsert(
        data.accounts.map((a) => ({
          user_id: userId,
          client_id: a.id,
          name: a.name,
          kind: a.kind,
          currency: a.currency,
          opening_balance_minor: a.openingBalanceMinor,
        })),
        { onConflict: 'user_id,client_id' },
      )
      .select('id, client_id');
    if (error) throw new Error(`Hesap aktarımı hatası: ${error.message}`);
    for (const r of rows ?? []) accMap.set(r.client_id, r.id);
    uploadedRecords += rows?.length ?? 0;
  }

  // 3. Tekrarlayan kurallar
  const recMap = new Map<string, string>();
  if (data.recurring.length > 0) {
    const { data: rows, error } = await supabase
      .from('recurring_transactions')
      .upsert(
        data.recurring.map((r) => ({
          user_id: userId,
          client_id: r.id,
          kind: r.kind,
          name: r.name,
          amount_minor: r.amountMinor,
          account_id: accMap.get(r.accountId)!,
          category_id: r.categoryId ?? null,
          frequency: r.frequency,
          day_of_month: r.dayOfMonth,
          start_on: r.startOn,
          end_on: r.endOn ?? null,
          installments_total: r.installmentsTotal ?? null,
          last_generated_on: r.lastGeneratedOn ?? null,
          active: r.active,
        })),
        { onConflict: 'user_id,client_id' },
      )
      .select('id, client_id');
    if (error) throw new Error(`Düzenli işlem aktarımı hatası: ${error.message}`);
    for (const r of rows ?? []) recMap.set(r.client_id, r.id);
    uploadedRecords += rows?.length ?? 0;
  }

  // 4. İşlemler
  const txMap = new Map<string, string>();
  if (data.transactions.length > 0) {
    const { data: rows, error } = await supabase
      .from('transactions')
      .upsert(
        data.transactions.map((t) => ({
          user_id: userId,
          client_id: t.id,
          kind: t.kind,
          amount_minor: t.amountMinor,
          gross_minor: t.grossMinor ?? null,
          deductions: t.deductions ?? null,
          account_id: accMap.get(t.accountId)!,
          to_account_id: t.toAccountId ? accMap.get(t.toAccountId) ?? null : null,
          category_id: t.categoryId ?? null,
          note: t.note ?? null,
          occurred_on: t.occurredOn,
          status: t.status,
          recurring_id: t.recurringId ? recMap.get(t.recurringId) ?? null : null,
        })),
        { onConflict: 'user_id,client_id' },
      )
      .select('id, client_id');
    if (error) throw new Error(`İşlem aktarımı hatası: ${error.message}`);
    for (const r of rows ?? []) txMap.set(r.client_id, r.id);
    uploadedRecords += rows?.length ?? 0;
  }

  // 5. Altın & Döviz lotları
  if (data.lots.length > 0) {
    const { error } = await supabase.from('asset_lots').upsert(
      data.lots.map((l) => ({
        user_id: userId,
        client_id: l.id,
        asset_key: l.assetKey,
        side: l.side,
        quantity: l.quantity,
        unit_price_minor: l.unitPriceMinor,
        occurred_on: l.occurredOn,
        note: l.note ?? null,
        funding_account_id: l.fundingAccountId ? accMap.get(l.fundingAccountId) ?? null : null,
      })),
      { onConflict: 'user_id,client_id' },
    );
    if (error) throw new Error(`Varlık lotu aktarımı hatası: ${error.message}`);
    uploadedRecords += data.lots.length;
  }

  // 6. Borç & Alacaklar + Ödemeleri
  if (data.debts.length > 0) {
    const { data: debtRows, error: debtErr } = await supabase
      .from('debts')
      .upsert(
        data.debts.map((d) => ({
          user_id: userId,
          client_id: d.id,
          direction: d.direction,
          person_name: d.personName,
          unit: d.unit,
          total_amount: d.totalAmount,
          due_on: d.dueOn ?? null,
          note: d.note ?? null,
        })),
        { onConflict: 'user_id,client_id' },
      )
      .select('id, client_id');
    if (debtErr) throw new Error(`Borç aktarımı hatası: ${debtErr.message}`);
    const debtMap = new Map((debtRows ?? []).map((r) => [r.client_id, r.id]));
    uploadedRecords += debtRows?.length ?? 0;

    const paymentPayloads = data.debts.flatMap((d) =>
      d.payments.map((p) => ({
        user_id: userId,
        debt_id: debtMap.get(d.id)!,
        client_id: p.id,
        quantity: p.quantity,
        unit_price_minor: p.unitPriceMinor,
        total_paid_minor: p.totalPaidMinor,
        occurred_on: p.occurredOn,
        funding_account_id: p.fundingAccountId ? accMap.get(p.fundingAccountId) ?? null : null,
        note: p.note ?? null,
      })),
    );
    if (paymentPayloads.length > 0) {
      const { error: dpErr } = await supabase
        .from('debt_payments')
        .upsert(paymentPayloads, { onConflict: 'user_id,client_id' });
      if (dpErr) throw new Error(`Borç ödemesi aktarımı hatası: ${dpErr.message}`);
      uploadedRecords += paymentPayloads.length;
    }
  }

  // 7. Hedefler & Katkılar
  if (data.goals.length > 0) {
    const { data: goalRows, error: goalErr } = await supabase
      .from('goals')
      .upsert(
        data.goals.map((g) => ({
          user_id: userId,
          client_id: g.id,
          title: g.title,
          icon: g.icon,
          target_minor: g.targetMinor,
          saved_minor: g.savedMinor,
          target_on: g.targetOn ?? null,
        })),
        { onConflict: 'user_id,client_id' },
      )
      .select('id, client_id');
    if (goalErr) throw new Error(`Hedef aktarımı hatası: ${goalErr.message}`);
    const goalMap = new Map((goalRows ?? []).map((r) => [r.client_id, r.id]));
    uploadedRecords += goalRows?.length ?? 0;

    const validContributions = data.goalContributions.filter((c) => goalMap.has(c.goalId));
    if (validContributions.length > 0) {
      const { error: gcErr } = await supabase.from('goal_contributions').upsert(
        validContributions.map((c) => ({
          user_id: userId,
          goal_id: goalMap.get(c.goalId)!,
          client_id: c.id,
          delta_minor: c.deltaMinor,
          occurred_on: c.occurredOn,
          note: c.note ?? null,
        })),
        { onConflict: 'user_id,client_id' },
      );
      if (gcErr) throw new Error(`Hedef geçmişi aktarımı hatası: ${gcErr.message}`);
      uploadedRecords += validContributions.length;
    }
  }

  // 8. Notlar
  if (data.notes.length > 0) {
    const { error: noteErr } = await supabase.from('notes').upsert(
      data.notes.map((n) => ({
        user_id: userId,
        client_id: n.id,
        title: n.title,
        body: n.body,
        pinned: n.pinned,
      })),
      { onConflict: 'user_id,client_id' },
    );
    if (noteErr) throw new Error(`Not aktarımı hatası: ${noteErr.message}`);
    uploadedRecords += data.notes.length;
  }

  // 9. Belgeler + Özel Depolama
  for (const doc of data.documents) {
    let storagePath = doc.storagePath;
    if (!storagePath && doc.localUri) {
      try {
        storagePath = await uploadPrivateDocument({
          userId,
          docId: doc.id,
          fileName: doc.fileName,
          mimeType: doc.mimeType,
          localUri: doc.localUri,
        });
        uploadedFiles += 1;
      } catch (err) {
        warnings.push(`${doc.title}: ${err instanceof Error ? err.message : 'dosya yüklenemedi'}`);
      }
    }

    const { data: docRows, error: docErr } = await supabase
      .from('documents')
      .upsert(
        {
          user_id: userId,
          client_id: doc.id,
          title: doc.title,
          file_name: doc.fileName,
          mime_type: doc.mimeType,
          size_bytes: doc.sizeBytes,
          category: doc.category,
          storage_path: storagePath ?? null,
          sync_status: storagePath ? 'synced' : 'local',
        },
        { onConflict: 'user_id,client_id' },
      )
      .select('id');

    if (docErr) {
      warnings.push(`${doc.title}: ${docErr.message}`);
      continue;
    }
    uploadedRecords += 1;

    const remoteDocId = docRows?.[0]?.id;
    const remoteTxId = doc.transactionId ? txMap.get(doc.transactionId) : undefined;
    if (remoteDocId && remoteTxId) {
      await supabase.from('transaction_attachments').upsert(
        {
          user_id: userId,
          transaction_id: remoteTxId,
          document_id: remoteDocId,
        },
        { onConflict: 'transaction_id,document_id' },
      );
    }
  }

  return { uploadedRecords, uploadedFiles, warnings };
}
