import type { SupabaseClient } from '@supabase/supabase-js';
import {
  mapRemoteRowsToCloudSnapshot,
  type CloudSnapshot,
  type RawCloudTables,
  type RemoteAccountRow,
  type RemoteAssetLotRow,
  type RemoteDebtPaymentRow,
  type RemoteDebtRow,
  type RemoteDocumentRow,
  type RemoteGoalContributionRow,
  type RemoteGoalRow,
  type RemoteNoteRow,
  type RemotePreferencesRow,
  type RemoteProfileRow,
  type RemoteRecurringRow,
  type RemoteTransactionAttachmentRow,
  type RemoteTransactionRow,
} from '@/domain/cloudSync';
import { validateLocalDataForMigration } from '@/domain/migrationValidation';
import type { AurumData } from '@/store/createAurumStore';
import { uploadPrivateDocument } from './storage';

export interface SyncPushResult {
  uploadedRecords: number;
  uploadedFiles: number;
  deletedRecords: number;
  warnings: string[];
}

export interface PushOptions {
  pruneDeleted?: boolean;
  onDocumentUploaded?: (docId: string, storagePath: string) => void;
}

/**
 * Kullanıcının Supabase üzerindeki tüm tablolarını paralel olarak çeker ve yerel formata çevirir.
 */
export async function pullCloudSnapshot(userId: string, supabase: SupabaseClient): Promise<CloudSnapshot> {
  const [
    profilesRes,
    prefsRes,
    accountsRes,
    recurringRes,
    txRes,
    lotsRes,
    debtsRes,
    debtPayRes,
    goalsRes,
    goalContribRes,
    notesRes,
    docsRes,
    attRes,
  ] = await Promise.all([
    supabase.from('profiles').select('id, display_name').eq('id', userId),
    supabase.from('user_preferences').select('user_id, theme, hide_balances').eq('user_id', userId),
    supabase
      .from('accounts')
      .select('id, client_id, name, kind, currency, opening_balance_minor, created_at')
      .eq('user_id', userId),
    supabase
      .from('recurring_transactions')
      .select(
        'id, client_id, kind, name, amount_minor, account_id, category_id, frequency, day_of_month, start_on, end_on, installments_total, last_generated_on, active, created_at',
      )
      .eq('user_id', userId),
    supabase
      .from('transactions')
      .select(
        'id, client_id, kind, amount_minor, gross_minor, deductions, account_id, to_account_id, category_id, note, occurred_on, status, recurring_id, created_at',
      )
      .eq('user_id', userId),
    supabase
      .from('asset_lots')
      .select('id, client_id, asset_key, side, quantity, unit_price_minor, occurred_on, note, funding_account_id, created_at')
      .eq('user_id', userId),
    supabase
      .from('debts')
      .select('id, client_id, direction, person_name, unit, total_amount, due_on, note, created_at')
      .eq('user_id', userId),
    supabase
      .from('debt_payments')
      .select('id, debt_id, client_id, quantity, unit_price_minor, total_paid_minor, occurred_on, funding_account_id, note, created_at')
      .eq('user_id', userId),
    supabase
      .from('goals')
      .select('id, client_id, title, icon, target_minor, saved_minor, target_on, created_at')
      .eq('user_id', userId),
    supabase
      .from('goal_contributions')
      .select('id, goal_id, client_id, delta_minor, occurred_on, note, created_at')
      .eq('user_id', userId),
    supabase
      .from('notes')
      .select('id, client_id, title, body, pinned, created_at, updated_at')
      .eq('user_id', userId),
    supabase
      .from('documents')
      .select(
        'id, client_id, title, file_name, mime_type, size_bytes, category, storage_path, checksum_sha256, sync_status, created_at, updated_at',
      )
      .eq('user_id', userId),
    supabase.from('transaction_attachments').select('id, transaction_id, document_id').eq('user_id', userId),
  ]);

  const errors = [
    profilesRes.error,
    prefsRes.error,
    accountsRes.error,
    recurringRes.error,
    txRes.error,
    lotsRes.error,
    debtsRes.error,
    debtPayRes.error,
    goalsRes.error,
    goalContribRes.error,
    notesRes.error,
    docsRes.error,
    attRes.error,
  ].filter(Boolean);

  if (errors.length > 0) {
    throw new Error(`Bulut verisi çekilemedi: ${errors[0]!.message}`);
  }

  const raw: RawCloudTables = {
    profiles: (profilesRes.data ?? []) as RemoteProfileRow[],
    user_preferences: (prefsRes.data ?? []) as RemotePreferencesRow[],
    accounts: (accountsRes.data ?? []) as RemoteAccountRow[],
    recurring_transactions: (recurringRes.data ?? []) as RemoteRecurringRow[],
    transactions: (txRes.data ?? []) as RemoteTransactionRow[],
    asset_lots: (lotsRes.data ?? []) as RemoteAssetLotRow[],
    debts: (debtsRes.data ?? []) as RemoteDebtRow[],
    debt_payments: (debtPayRes.data ?? []) as RemoteDebtPaymentRow[],
    goals: (goalsRes.data ?? []) as RemoteGoalRow[],
    goal_contributions: (goalContribRes.data ?? []) as RemoteGoalContributionRow[],
    notes: (notesRes.data ?? []) as RemoteNoteRow[],
    documents: (docsRes.data ?? []) as RemoteDocumentRow[],
    transaction_attachments: (attRes.data ?? []) as RemoteTransactionAttachmentRow[],
  };

  return mapRemoteRowsToCloudSnapshot(raw);
}

async function pruneMissingClientIds(
  supabase: SupabaseClient,
  table: string,
  userId: string,
  keepClientIds: ReadonlySet<string>,
): Promise<number> {
  const { data: rows, error } = await supabase.from(table).select('id, client_id').eq('user_id', userId);
  if (error) throw new Error(`${table} temizleme okunamadı: ${error.message}`);
  const staleIds = (rows ?? [])
    .filter((r: { id: string; client_id: string }) => !keepClientIds.has(r.client_id))
    .map((r: { id: string }) => r.id);
  if (staleIds.length === 0) return 0;

  const { error: delErr } = await supabase.from(table).delete().in('id', staleIds).eq('user_id', userId);
  if (delErr) throw new Error(`${table} silme hatası: ${delErr.message}`);
  return staleIds.length;
}

/**
 * Yerel veriyi Supabase PostgreSQL + özel bucket'a idempotent olarak eşitler.
 * `pruneDeleted` açıkken silinen kayıtları ters foreign-key sırasıyla buluttan kaldırır.
 */
export async function pushLocalSnapshotToCloud(
  data: AurumData,
  userId: string,
  supabase: SupabaseClient,
  opts: PushOptions = {},
): Promise<SyncPushResult> {
  const validation = validateLocalDataForMigration(data);
  if (!validation.valid) {
    throw new Error(validation.errors[0] ?? 'Yerel veri doğrulamadan geçemedi.');
  }

  let uploadedRecords = 0;
  let uploadedFiles = 0;
  let deletedRecords = 0;
  const warnings: string[] = [];

  // 1. Profil & Tercihler
  const { error: profErr } = await supabase
    .from('profiles')
    .upsert({ id: userId, display_name: data.profile.name.trim() || null }, { onConflict: 'id' });
  if (profErr) throw new Error(`Profil eşitleme hatası: ${profErr.message}`);

  const { error: prefErr } = await supabase.from('user_preferences').upsert(
    {
      user_id: userId,
      theme: data.profile.theme,
      hide_balances: data.profile.hideBalances,
    },
    { onConflict: 'user_id' },
  );
  if (prefErr) throw new Error(`Tercih eşitleme hatası: ${prefErr.message}`);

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
    if (error) throw new Error(`Hesap eşitleme hatası: ${error.message}`);
    for (const r of rows ?? []) accMap.set(r.client_id, r.id);
    uploadedRecords += rows?.length ?? 0;
  }

  // 3. Tekrarlayan kurallar
  const recMap = new Map<string, string>();
  const validRecurring = data.recurring.filter((r) => accMap.has(r.accountId));
  if (validRecurring.length > 0) {
    const { data: rows, error } = await supabase
      .from('recurring_transactions')
      .upsert(
        validRecurring.map((r) => ({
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
    if (error) throw new Error(`Düzenli işlem eşitleme hatası: ${error.message}`);
    for (const r of rows ?? []) recMap.set(r.client_id, r.id);
    uploadedRecords += rows?.length ?? 0;
  }

  // 4. İşlemler
  const txMap = new Map<string, string>();
  const validTxs = data.transactions.filter((t) => accMap.has(t.accountId));
  if (validTxs.length > 0) {
    const { data: rows, error } = await supabase
      .from('transactions')
      .upsert(
        validTxs.map((t) => ({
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
    if (error) throw new Error(`İşlem eşitleme hatası: ${error.message}`);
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
    if (error) throw new Error(`Varlık lotu eşitleme hatası: ${error.message}`);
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
    if (debtErr) throw new Error(`Borç eşitleme hatası: ${debtErr.message}`);
    const debtMap = new Map((debtRows ?? []).map((r) => [r.client_id, r.id]));
    uploadedRecords += debtRows?.length ?? 0;

    const paymentPayloads = data.debts.flatMap((d) =>
      d.payments
        .filter(() => debtMap.has(d.id))
        .map((p) => ({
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
      if (dpErr) throw new Error(`Borç ödemesi eşitleme hatası: ${dpErr.message}`);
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
    if (goalErr) throw new Error(`Hedef eşitleme hatası: ${goalErr.message}`);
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
      if (gcErr) throw new Error(`Hedef geçmişi eşitleme hatası: ${gcErr.message}`);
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
    if (noteErr) throw new Error(`Not eşitleme hatası: ${noteErr.message}`);
    uploadedRecords += data.notes.length;
  }

  // 9. Belgeler + Özel Depolama
  const activeAttachmentKeys = new Set<string>();
  for (const doc of data.documents) {
    let storagePath = doc.storagePath;
    if (!storagePath && doc.localUri) {
      try {
        storagePath = await uploadPrivateDocument({
          userId,
          docId: doc.id,
          fileName: doc.fileName,
          mimeType: doc.mimeType,
          sizeBytes: doc.sizeBytes,
          localUri: doc.localUri,
        });
        uploadedFiles += 1;
        opts.onDocumentUploaded?.(doc.id, storagePath);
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
      activeAttachmentKeys.add(`${remoteTxId}:${remoteDocId}`);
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

  // 10. Silinen yerel kayıtları ters foreign-key sırasıyla buluttan temizle
  if (opts.pruneDeleted !== false) {
    const { data: attRows, error: attListErr } = await supabase
      .from('transaction_attachments')
      .select('id, transaction_id, document_id')
      .eq('user_id', userId);
    if (attListErr) throw new Error(`Belge eki okunamadı: ${attListErr.message}`);
    const staleAttIds = (attRows ?? [])
      .filter((r: { id: string; transaction_id: string; document_id: string }) =>
        !activeAttachmentKeys.has(`${r.transaction_id}:${r.document_id}`),
      )
      .map((r: { id: string }) => r.id);
    if (staleAttIds.length > 0) {
      const { error: delAttErr } = await supabase
        .from('transaction_attachments')
        .delete()
        .in('id', staleAttIds)
        .eq('user_id', userId);
      if (delAttErr) throw new Error(`Belge eki silme hatası: ${delAttErr.message}`);
      deletedRecords += staleAttIds.length;
    }

    deletedRecords += await pruneMissingClientIds(
      supabase,
      'documents',
      userId,
      new Set(data.documents.map((d) => d.id)),
    );
    deletedRecords += await pruneMissingClientIds(
      supabase,
      'notes',
      userId,
      new Set(data.notes.map((n) => n.id)),
    );
    deletedRecords += await pruneMissingClientIds(
      supabase,
      'goal_contributions',
      userId,
      new Set(data.goalContributions.map((c) => c.id)),
    );
    deletedRecords += await pruneMissingClientIds(
      supabase,
      'goals',
      userId,
      new Set(data.goals.map((g) => g.id)),
    );
    deletedRecords += await pruneMissingClientIds(
      supabase,
      'debt_payments',
      userId,
      new Set(data.debts.flatMap((d) => d.payments.map((p) => p.id))),
    );
    deletedRecords += await pruneMissingClientIds(
      supabase,
      'debts',
      userId,
      new Set(data.debts.map((d) => d.id)),
    );
    deletedRecords += await pruneMissingClientIds(
      supabase,
      'asset_lots',
      userId,
      new Set(data.lots.map((l) => l.id)),
    );
    deletedRecords += await pruneMissingClientIds(
      supabase,
      'transactions',
      userId,
      new Set(validTxs.map((t) => t.id)),
    );
    deletedRecords += await pruneMissingClientIds(
      supabase,
      'recurring_transactions',
      userId,
      new Set(validRecurring.map((r) => r.id)),
    );
    deletedRecords += await pruneMissingClientIds(
      supabase,
      'accounts',
      userId,
      new Set(data.accounts.map((a) => a.id)),
    );
  }

  return { uploadedRecords, uploadedFiles, deletedRecords, warnings };
}
