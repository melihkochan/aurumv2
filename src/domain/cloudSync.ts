import type {
  Account,
  AccountKind,
  AssetKey,
  AssetLot,
  Currency,
  DebtDirection,
  DebtPayment,
  DebtPaymentSource,
  DebtRecord,
  DebtUnit,
  DocumentCategory,
  DocumentSyncStatus,
  Frequency,
  Goal,
  GoalContribution,
  LotSide,
  Note,
  Recurring,
  Transaction,
  TransactionDeduction,
  TransactionLineItem,
  TxKind,
  TxStatus,
  VaultDocument,
  WatchMediaType,
  WatchStatus,
  WatchlistItem,
} from './types';
import type { AurumData, ThemePref } from '@/store/createAurumStore';

export interface CloudSnapshot {
  hasData: boolean;
  profileName?: string;
  theme?: ThemePref;
  hideBalances?: boolean;
  vaultPinHash?: string;
  customSubcategories?: Record<string, string[]>;
  accounts: Account[];
  transactions: Transaction[];
  lots: AssetLot[];
  recurring: Recurring[];
  goals: Goal[];
  goalContributions: GoalContribution[];
  notes: Note[];
  debts: DebtRecord[];
  documents: VaultDocument[];
  watchlist: WatchlistItem[];
}

export interface RemoteProfileRow {
  id: string;
  display_name: string | null;
}

export interface RemotePreferencesRow {
  user_id: string;
  theme: ThemePref;
  hide_balances: boolean;
  vault_pin_hash?: string | null;
  custom_subcategories?: Record<string, string[]> | null;
}

export interface RemoteAccountRow {
  id: string;
  client_id: string;
  name: string;
  kind: AccountKind;
  currency: Currency;
  opening_balance_minor: number | string;
  card_color?: string | null;
  bank_name?: string | null;
  holder_name?: string | null;
  last4?: string | null;
  expiry?: string | null;
  iban?: string | null;
  created_at: string;
}

export interface RemoteRecurringRow {
  id: string;
  client_id: string;
  kind: 'income' | 'expense';
  name: string;
  amount_minor: number | string;
  account_id: string;
  category_id: string | null;
  frequency: Frequency;
  day_of_month: number;
  start_on: string;
  end_on: string | null;
  installments_total: number | null;
  last_generated_on: string | null;
  active: boolean;
  created_at: string;
}

export interface RemoteTransactionRow {
  id: string;
  client_id: string;
  kind: TxKind;
  amount_minor: number | string;
  gross_minor: number | string | null;
  deductions: TransactionDeduction[] | null;
  account_id: string;
  to_account_id: string | null;
  category_id: string | null;
  subcategory?: string | null;
  line_items?: TransactionLineItem[] | null;
  note: string | null;
  occurred_on: string;
  status: TxStatus;
  recurring_id: string | null;
  created_at: string;
}

export interface RemoteAssetLotRow {
  id: string;
  client_id: string;
  asset_key: AssetKey;
  side: LotSide;
  quantity: number | string;
  unit_price_minor: number | string;
  occurred_on: string;
  note: string | null;
  funding_account_id: string | null;
  created_at: string;
}

export interface RemoteDebtRow {
  id: string;
  client_id: string;
  direction: DebtDirection;
  person_name: string;
  unit: DebtUnit;
  total_amount: number | string;
  due_on: string | null;
  note: string | null;
  created_at: string;
}

export interface RemoteDebtPaymentRow {
  id: string;
  debt_id: string;
  client_id: string;
  quantity: number | string;
  unit_price_minor: number | string;
  total_paid_minor: number | string;
  occurred_on: string;
  funding_account_id: string | null;
  payment_source?: DebtPaymentSource | null;
  linked_lot_id?: string | null;
  note: string | null;
  created_at: string;
}

export interface RemoteGoalRow {
  id: string;
  client_id: string;
  title: string;
  icon: string;
  target_minor: number | string;
  saved_minor: number | string;
  target_on: string | null;
  created_at: string;
}

export interface RemoteGoalContributionRow {
  id: string;
  goal_id: string;
  client_id: string;
  delta_minor: number | string;
  occurred_on: string;
  note: string | null;
  created_at: string;
}

export interface RemoteNoteRow {
  id: string;
  client_id: string;
  title: string;
  body: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface RemoteDocumentRow {
  id: string;
  client_id: string;
  title: string;
  file_name: string;
  mime_type: string;
  size_bytes: number | string;
  category: DocumentCategory;
  storage_path: string | null;
  checksum_sha256: string | null;
  sync_status: DocumentSyncStatus;
  created_at: string;
  updated_at: string;
}

export interface RemoteTransactionAttachmentRow {
  id: string;
  transaction_id: string;
  document_id: string;
}

export interface RemoteWatchlistRow {
  id: string;
  client_id: string;
  title: string;
  media_type: WatchMediaType;
  status: WatchStatus;
  rating: number | null;
  year: string | null;
  poster_url: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface RawCloudTables {
  profiles: RemoteProfileRow[];
  user_preferences: RemotePreferencesRow[];
  accounts: RemoteAccountRow[];
  recurring_transactions: RemoteRecurringRow[];
  transactions: RemoteTransactionRow[];
  asset_lots: RemoteAssetLotRow[];
  debts: RemoteDebtRow[];
  debt_payments: RemoteDebtPaymentRow[];
  goals: RemoteGoalRow[];
  goal_contributions: RemoteGoalContributionRow[];
  notes: RemoteNoteRow[];
  documents: RemoteDocumentRow[];
  transaction_attachments: RemoteTransactionAttachmentRow[];
  watchlist_items?: RemoteWatchlistRow[];
}

function toInt(val: number | string | null | undefined, fallback = 0): number {
  if (val === null || val === undefined) return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? Math.round(n) : fallback;
}

function toFloat(val: number | string | null | undefined, fallback = 0): number {
  if (val === null || val === undefined) return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function sanitizeDeductions(raw: unknown): TransactionDeduction[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  return raw
    .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
    .map((d, idx) => ({
      id: typeof d.id === 'string' && d.id ? d.id : `ded_${idx}`,
      label: typeof d.label === 'string' ? d.label : 'Kesinti',
      amountMinor: toInt(d.amountMinor as number | string | undefined, 0),
    }));
}

function sanitizeLineItems(raw: unknown): TransactionLineItem[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  return raw
    .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
    .map((d, idx) => ({
      id: typeof d.id === 'string' && d.id ? d.id : `li_${idx}`,
      label: typeof d.label === 'string' ? d.label : 'Kalem',
      amountMinor: toInt(d.amountMinor as number | string | undefined, 0),
    }));
}

function sanitizeCustomSubcategories(raw: unknown): Record<string, string[]> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, string[]> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(val)) {
      const cleaned = val.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
      if (cleaned.length > 0) out[key] = cleaned;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * Cihazdaki yerel verinin hiç dokunulmamış varsayılan başlangıç durumu olup olmadığını kontrol eder.
 */
export function isLocalDataPristine(data: AurumData): boolean {
  if (
    data.transactions.length > 0 ||
    data.lots.length > 0 ||
    data.recurring.length > 0 ||
    data.goals.length > 0 ||
    data.goalContributions.length > 0 ||
    data.notes.length > 0 ||
    data.debts.length > 0 ||
    data.documents.length > 0 ||
    (data.watchlist?.length ?? 0) > 0 ||
    data.profile.name.trim().length > 0 ||
    data.profile.hideBalances
  ) {
    return false;
  }

  if (data.accounts.length !== 2) return false;
  const byId = new Map(data.accounts.map((a) => [a.id, a]));
  const bank = byId.get('acc_bank');
  const cash = byId.get('acc_cash');
  if (!bank || !cash) return false;

  return (
    bank.name === 'Banka Hesabı' &&
    bank.kind === 'bank' &&
    bank.currency === 'TRY' &&
    bank.openingBalanceMinor === 0 &&
    !bank.creditLimitMinor &&
    !bank.paymentDueDay &&
    !bank.archived &&
    cash.name === 'Nakit' &&
    cash.kind === 'cash' &&
    cash.currency === 'TRY' &&
    cash.openingBalanceMinor === 0 &&
    !cash.creditLimitMinor &&
    !cash.paymentDueDay &&
    !cash.archived
  );
}

/**
 * Buluta gönderilen alanlar üzerinden deterministik parmak izi üretir.
 * Canlı piyasa kuru güncellemeleri (`prices*`) ve geçici cihaz içi belge alanları hariç tutulur.
 */
export function computeSyncFingerprint(data: AurumData): string {
  const byId = <T extends { id: string }>(arr: readonly T[]): T[] =>
    [...arr].sort((a, b) => a.id.localeCompare(b.id));

  const payload = {
    profile: {
      name: data.profile.name.trim(),
      theme: data.profile.theme,
      hideBalances: data.profile.hideBalances,
      vaultPinHash: data.profile.vaultPinHash ?? null,
      customSubcategories: data.profile.customSubcategories ?? null,
    },
    accounts: byId(data.accounts).map((a) => ({
      id: a.id,
      name: a.name,
      kind: a.kind,
      currency: a.currency,
      openingBalanceMinor: a.openingBalanceMinor,
      cardColor: a.cardColor ?? null,
      bankName: a.bankName ?? null,
      holderName: a.holderName ?? null,
      last4: a.last4 ?? null,
      expiry: a.expiry ?? null,
      iban: a.iban ?? null,
    })),
    recurring: byId(data.recurring).map((r) => ({
      id: r.id,
      kind: r.kind,
      name: r.name,
      amountMinor: r.amountMinor,
      accountId: r.accountId,
      categoryId: r.categoryId ?? null,
      frequency: r.frequency,
      dayOfMonth: r.dayOfMonth,
      startOn: r.startOn,
      endOn: r.endOn ?? null,
      installmentsTotal: r.installmentsTotal ?? null,
      lastGeneratedOn: r.lastGeneratedOn ?? null,
      active: r.active,
    })),
    transactions: byId(data.transactions).map((t) => ({
      id: t.id,
      kind: t.kind,
      amountMinor: t.amountMinor,
      grossMinor: t.grossMinor ?? null,
      deductions: t.deductions ?? null,
      accountId: t.accountId,
      toAccountId: t.toAccountId ?? null,
      categoryId: t.categoryId ?? null,
      subcategory: t.subcategory ?? null,
      lineItems: t.lineItems ?? null,
      note: t.note ?? null,
      occurredOn: t.occurredOn,
      status: t.status,
      recurringId: t.recurringId ?? null,
    })),
    lots: byId(data.lots).map((l) => ({
      id: l.id,
      assetKey: l.assetKey,
      side: l.side,
      quantity: l.quantity,
      unitPriceMinor: l.unitPriceMinor,
      occurredOn: l.occurredOn,
      note: l.note ?? null,
      fundingAccountId: l.fundingAccountId ?? null,
    })),
    debts: byId(data.debts).map((d) => ({
      id: d.id,
      direction: d.direction,
      personName: d.personName,
      unit: d.unit,
      totalAmount: d.totalAmount,
      dueOn: d.dueOn ?? null,
      note: d.note ?? null,
      payments: byId(d.payments).map((p) => ({
        id: p.id,
        quantity: p.quantity,
        unitPriceMinor: p.unitPriceMinor,
        totalPaidMinor: p.totalPaidMinor,
        occurredOn: p.occurredOn,
        fundingAccountId: p.fundingAccountId ?? null,
        paymentSource: p.paymentSource ?? null,
        linkedLotId: p.linkedLotId ?? null,
        note: p.note ?? null,
      })),
    })),
    goals: byId(data.goals).map((g) => ({
      id: g.id,
      title: g.title,
      icon: g.icon,
      targetMinor: g.targetMinor,
      savedMinor: g.savedMinor,
      targetOn: g.targetOn ?? null,
    })),
    goalContributions: byId(data.goalContributions).map((gc) => ({
      id: gc.id,
      goalId: gc.goalId,
      deltaMinor: gc.deltaMinor,
      occurredOn: gc.occurredOn,
      note: gc.note ?? null,
    })),
    notes: byId(data.notes).map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      pinned: n.pinned,
    })),
    documents: byId(data.documents).map((doc) => ({
      id: doc.id,
      title: doc.title,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
      category: doc.category,
      transactionId: doc.transactionId ?? null,
      storagePath: doc.storagePath ?? null,
      checksumSha256: doc.checksumSha256 ?? null,
    })),
    watchlist: byId(data.watchlist ?? []).map((w) => ({
      id: w.id,
      title: w.title,
      mediaType: w.mediaType,
      status: w.status,
      rating: w.rating ?? null,
      year: w.year ?? null,
      posterUrl: w.posterUrl ?? null,
      note: w.note ?? null,
    })),
  };

  return JSON.stringify(payload);
}

export function mapRemoteRowsToCloudSnapshot(raw: RawCloudTables): CloudSnapshot {
  const accountClientIdByUuid = new Map(raw.accounts.map((a) => [a.id, a.client_id]));
  const recurringClientIdByUuid = new Map(raw.recurring_transactions.map((r) => [r.id, r.client_id]));
  const txClientIdByUuid = new Map(raw.transactions.map((t) => [t.id, t.client_id]));
  const debtClientIdByUuid = new Map(raw.debts.map((d) => [d.id, d.client_id]));
  const goalClientIdByUuid = new Map(raw.goals.map((g) => [g.id, g.client_id]));
  const docClientIdByUuid = new Map(raw.documents.map((d) => [d.id, d.client_id]));

  const accounts: Account[] = raw.accounts
    .map((a) => ({
      id: a.client_id,
      name: a.name,
      kind: a.kind,
      currency: a.currency,
      openingBalanceMinor: toInt(a.opening_balance_minor, 0),
      cardColor: a.card_color ?? undefined,
      bankName: a.bank_name ?? undefined,
      holderName: a.holder_name ?? undefined,
      last4: a.last4 ?? undefined,
      expiry: a.expiry ?? undefined,
      iban: a.iban ?? undefined,
      createdAt: a.created_at,
    }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const recurring: Recurring[] = raw.recurring_transactions
    .filter((r) => accountClientIdByUuid.has(r.account_id))
    .map((r) => ({
      id: r.client_id,
      kind: r.kind,
      name: r.name,
      amountMinor: toInt(r.amount_minor, 0),
      accountId: accountClientIdByUuid.get(r.account_id)!,
      categoryId: r.category_id ?? undefined,
      frequency: r.frequency,
      dayOfMonth: r.day_of_month,
      startOn: r.start_on,
      endOn: r.end_on ?? undefined,
      installmentsTotal: r.installments_total ?? undefined,
      lastGeneratedOn: r.last_generated_on ?? undefined,
      active: r.active,
      createdAt: r.created_at,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const transactions: Transaction[] = raw.transactions
    .filter((t) => accountClientIdByUuid.has(t.account_id))
    .map((t) => ({
      id: t.client_id,
      kind: t.kind,
      amountMinor: toInt(t.amount_minor, 0),
      grossMinor: t.gross_minor !== null && t.gross_minor !== undefined ? toInt(t.gross_minor, 0) : undefined,
      deductions: sanitizeDeductions(t.deductions),
      accountId: accountClientIdByUuid.get(t.account_id)!,
      toAccountId: t.to_account_id ? accountClientIdByUuid.get(t.to_account_id) : undefined,
      categoryId: t.category_id ?? undefined,
      subcategory: t.subcategory ?? undefined,
      lineItems: sanitizeLineItems(t.line_items),
      note: t.note ?? undefined,
      occurredOn: t.occurred_on,
      status: t.status,
      recurringId: t.recurring_id ? recurringClientIdByUuid.get(t.recurring_id) : undefined,
      createdAt: t.created_at,
    }))
    .sort((a, b) =>
      a.occurredOn === b.occurredOn
        ? b.createdAt.localeCompare(a.createdAt)
        : b.occurredOn.localeCompare(a.occurredOn),
    );

  const lots: AssetLot[] = raw.asset_lots
    .map((l) => ({
      id: l.client_id,
      assetKey: l.asset_key,
      side: l.side,
      quantity: toFloat(l.quantity, 0),
      unitPriceMinor: toInt(l.unit_price_minor, 0),
      occurredOn: l.occurred_on,
      note: l.note ?? undefined,
      fundingAccountId: l.funding_account_id ? accountClientIdByUuid.get(l.funding_account_id) : undefined,
      createdAt: l.created_at,
    }))
    .sort((a, b) =>
      a.occurredOn === b.occurredOn
        ? b.createdAt.localeCompare(a.createdAt)
        : b.occurredOn.localeCompare(a.occurredOn),
    );

  const paymentsByDebtClientId = new Map<string, DebtPayment[]>();
  for (const p of raw.debt_payments) {
    const debtClientId = debtClientIdByUuid.get(p.debt_id);
    if (!debtClientId) continue;
    const list = paymentsByDebtClientId.get(debtClientId) ?? [];
    list.push({
      id: p.client_id,
      quantity: toFloat(p.quantity, 0),
      unitPriceMinor: toInt(p.unit_price_minor, 0),
      totalPaidMinor: toInt(p.total_paid_minor, 0),
      occurredOn: p.occurred_on,
      fundingAccountId: p.funding_account_id ? accountClientIdByUuid.get(p.funding_account_id) : undefined,
      paymentSource: p.payment_source ?? (p.funding_account_id ? 'account' : 'none'),
      linkedLotId: p.linked_lot_id ?? undefined,
      note: p.note ?? undefined,
      createdAt: p.created_at,
    });
    paymentsByDebtClientId.set(debtClientId, list);
  }

  const debts: DebtRecord[] = raw.debts
    .map((d) => {
      const payments = (paymentsByDebtClientId.get(d.client_id) ?? []).sort((a, b) =>
        a.occurredOn === b.occurredOn
          ? b.createdAt.localeCompare(a.createdAt)
          : b.occurredOn.localeCompare(a.occurredOn),
      );
      return {
        id: d.client_id,
        direction: d.direction,
        personName: d.person_name,
        unit: d.unit,
        totalAmount: toFloat(d.total_amount, 0),
        dueOn: d.due_on ?? undefined,
        note: d.note ?? undefined,
        payments,
        createdAt: d.created_at,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const goals: Goal[] = raw.goals
    .map((g) => ({
      id: g.client_id,
      title: g.title,
      icon: g.icon,
      targetMinor: toInt(g.target_minor, 0),
      savedMinor: toInt(g.saved_minor, 0),
      targetOn: g.target_on ?? undefined,
      createdAt: g.created_at,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const goalContributions: GoalContribution[] = raw.goal_contributions
    .filter((gc) => goalClientIdByUuid.has(gc.goal_id))
    .map((gc) => ({
      id: gc.client_id,
      goalId: goalClientIdByUuid.get(gc.goal_id)!,
      deltaMinor: toInt(gc.delta_minor, 0),
      occurredOn: gc.occurred_on,
      note: gc.note ?? undefined,
      createdAt: gc.created_at,
    }))
    .sort((a, b) =>
      a.occurredOn === b.occurredOn
        ? b.createdAt.localeCompare(a.createdAt)
        : b.occurredOn.localeCompare(a.occurredOn),
    );

  const notes: Note[] = raw.notes
    .map((n) => ({
      id: n.client_id,
      title: n.title,
      body: n.body,
      pinned: n.pinned,
      createdAt: n.created_at,
      updatedAt: n.updated_at,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const watchlist: WatchlistItem[] = (raw.watchlist_items ?? [])
    .map((w) => ({
      id: w.client_id,
      title: w.title,
      mediaType: w.media_type,
      status: w.status,
      rating: w.rating ?? undefined,
      year: w.year ?? undefined,
      posterUrl: w.poster_url ?? undefined,
      note: w.note ?? undefined,
      createdAt: w.created_at,
      updatedAt: w.updated_at,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const txClientIdByDocClientId = new Map<string, string>();
  for (const att of raw.transaction_attachments) {
    const docClientId = docClientIdByUuid.get(att.document_id);
    const txClientId = txClientIdByUuid.get(att.transaction_id);
    if (docClientId && txClientId && !txClientIdByDocClientId.has(docClientId)) {
      txClientIdByDocClientId.set(docClientId, txClientId);
    }
  }

  const documents: VaultDocument[] = raw.documents
    .map((doc) => ({
      id: doc.client_id,
      title: doc.title,
      fileName: doc.file_name,
      mimeType: doc.mime_type,
      sizeBytes: toInt(doc.size_bytes, 0),
      category: doc.category,
      transactionId: txClientIdByDocClientId.get(doc.client_id),
      storagePath: doc.storage_path ?? undefined,
      checksumSha256: doc.checksum_sha256 ?? undefined,
      syncStatus: doc.storage_path ? 'synced' : doc.sync_status,
      uploadedAt: doc.created_at,
      updatedAt: doc.updated_at,
    }))
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));

  const profileRow = raw.profiles[0];
  const prefRow = raw.user_preferences[0];

  const hasData =
    accounts.length > 0 ||
    transactions.length > 0 ||
    lots.length > 0 ||
    recurring.length > 0 ||
    debts.length > 0 ||
    goals.length > 0 ||
    notes.length > 0 ||
    documents.length > 0 ||
    watchlist.length > 0;

  return {
    hasData,
    profileName: profileRow?.display_name ?? undefined,
    theme: prefRow?.theme,
    hideBalances: prefRow?.hide_balances,
    vaultPinHash: prefRow?.vault_pin_hash ?? undefined,
    customSubcategories: sanitizeCustomSubcategories(prefRow?.custom_subcategories),
    accounts,
    transactions,
    lots,
    recurring,
    goals,
    goalContributions,
    notes,
    debts,
    documents,
    watchlist,
  };
}

function mergeCustomSubcategories(
  remote?: Record<string, string[]>,
  local?: Record<string, string[]>,
): Record<string, string[]> | undefined {
  if (!remote && !local) return undefined;
  const out: Record<string, string[]> = {};
  const keys = new Set([...Object.keys(remote ?? {}), ...Object.keys(local ?? {})]);
  for (const k of keys) {
    const merged = [...(remote?.[k] ?? [])];
    for (const item of local?.[k] ?? []) {
      if (!merged.some((x) => x.toLocaleLowerCase('tr-TR') === item.toLocaleLowerCase('tr-TR'))) {
        merged.push(item);
      }
    }
    if (merged.length > 0) out[k] = merged;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function applyCloudSnapshotToLocal(local: AurumData, cloud: CloudSnapshot): AurumData {
  const localAccountsById = new Map(local.accounts.map((a) => [a.id, a]));
  const localDocsById = new Map(local.documents.map((d) => [d.id, d]));

  const accounts: Account[] = cloud.accounts.map((a) => {
    const prev = localAccountsById.get(a.id);
    if (!prev) return a;
    return {
      ...a,
      cardColor: a.cardColor ?? prev.cardColor,
      bankName: a.bankName ?? prev.bankName,
      holderName: a.holderName ?? prev.holderName,
      last4: a.last4 ?? prev.last4,
      expiry: a.expiry ?? prev.expiry,
      iban: a.iban ?? prev.iban,
      creditLimitMinor: prev.creditLimitMinor,
      paymentDueDay: prev.paymentDueDay,
      archived: prev.archived,
    };
  });

  const documents: VaultDocument[] = cloud.documents.map((doc) => {
    const prev = localDocsById.get(doc.id);
    if (!prev) return doc;
    return {
      ...doc,
      localUri: prev.localUri ?? doc.localUri,
      storagePath: doc.storagePath ?? prev.storagePath,
    };
  });

  return {
    ...local,
    profile: {
      ...local.profile,
      name: cloud.profileName !== undefined ? cloud.profileName : local.profile.name,
      theme: cloud.theme ?? local.profile.theme,
      hideBalances: cloud.hideBalances ?? local.profile.hideBalances,
      vaultPinHash: cloud.vaultPinHash !== undefined ? cloud.vaultPinHash : local.profile.vaultPinHash,
      customSubcategories: cloud.customSubcategories ?? local.profile.customSubcategories,
    },
    accounts,
    transactions: cloud.transactions,
    lots: cloud.lots,
    recurring: cloud.recurring,
    goals: cloud.goals,
    goalContributions: cloud.goalContributions,
    notes: cloud.notes,
    debts: cloud.debts,
    documents,
    watchlist: cloud.watchlist,
  };
}

function unionById<T extends { id: string }>(remote: readonly T[], local: readonly T[]): T[] {
  const map = new Map<string, T>();
  for (const item of remote) map.set(item.id, item);
  for (const item of local) {
    if (!map.has(item.id)) map.set(item.id, item);
  }
  return [...map.values()];
}

/**
 * Hem cihazda hem bulutta veri olduğunda hiçbir kaydı silmeden kimliğe göre güvenli birleştirme yapar.
 */
export function mergeCloudAndLocalData(local: AurumData, cloud: CloudSnapshot): AurumData {
  const applied = applyCloudSnapshotToLocal(local, cloud);
  const remoteAccountsById = new Map(applied.accounts.map((a) => [a.id, a]));
  const localAccountsById = new Map(local.accounts.map((a) => [a.id, a]));

  const accounts: Account[] = [];
  for (const a of applied.accounts) accounts.push(a);
  for (const a of local.accounts) {
    if (!remoteAccountsById.has(a.id)) accounts.push(a);
  }
  for (let i = 0; i < accounts.length; i++) {
    const prev = localAccountsById.get(accounts[i]!.id);
    if (prev) {
      accounts[i] = {
        ...accounts[i]!,
        cardColor: accounts[i]!.cardColor ?? prev.cardColor,
        bankName: accounts[i]!.bankName ?? prev.bankName,
        holderName: accounts[i]!.holderName ?? prev.holderName,
        last4: accounts[i]!.last4 ?? prev.last4,
        expiry: accounts[i]!.expiry ?? prev.expiry,
        iban: accounts[i]!.iban ?? prev.iban,
        creditLimitMinor: accounts[i]!.creditLimitMinor ?? prev.creditLimitMinor,
        paymentDueDay: accounts[i]!.paymentDueDay ?? prev.paymentDueDay,
        archived: accounts[i]!.archived ?? prev.archived,
      };
    }
  }

  const remoteDebtsById = new Map(applied.debts.map((d) => [d.id, d]));
  const debts: DebtRecord[] = applied.debts.map((rd) => {
    const ld = local.debts.find((d) => d.id === rd.id);
    if (!ld) return rd;
    return {
      ...rd,
      payments: unionById(rd.payments, ld.payments).sort((a, b) =>
        a.occurredOn === b.occurredOn
          ? b.createdAt.localeCompare(a.createdAt)
          : b.occurredOn.localeCompare(a.occurredOn),
      ),
    };
  });
  for (const ld of local.debts) {
    if (!remoteDebtsById.has(ld.id)) debts.push(ld);
  }

  const remoteDocsById = new Map(applied.documents.map((d) => [d.id, d]));
  const documents: VaultDocument[] = [...applied.documents];
  for (const ld of local.documents) {
    if (!remoteDocsById.has(ld.id)) documents.push(ld);
  }

  return {
    ...local,
    profile: {
      ...local.profile,
      name: cloud.profileName || local.profile.name,
      theme: local.profile.theme,
      hideBalances: local.profile.hideBalances,
      vaultPinHash: local.profile.vaultPinHash ?? cloud.vaultPinHash,
      customSubcategories: mergeCustomSubcategories(cloud.customSubcategories, local.profile.customSubcategories),
    },
    accounts,
    recurring: unionById(applied.recurring, local.recurring),
    transactions: unionById(applied.transactions, local.transactions),
    lots: unionById(applied.lots, local.lots),
    debts,
    goals: unionById(applied.goals, local.goals),
    goalContributions: unionById(applied.goalContributions, local.goalContributions),
    notes: unionById(applied.notes, local.notes),
    documents,
    watchlist: unionById(applied.watchlist, local.watchlist ?? []),
  };
}
