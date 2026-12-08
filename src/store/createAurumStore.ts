import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { createStore } from 'zustand/vanilla';
import { DEFAULT_CATEGORIES } from '@/domain/categories';
import { todayISO } from '@/domain/dates';
import { computeNetFromDeductions, generateDueTransactions } from '@/domain/engine';
import { SAMPLE_PRICES, type PriceChangeMap, type PriceSource } from '@/domain/market';
import type {
  Account,
  AssetLot,
  Category,
  DebtPayment,
  DebtRecord,
  Goal,
  GoalContribution,
  ISODate,
  Note,
  PriceMap,
  Recurring,
  ReminderPrefs,
  Transaction,
  TransactionDeduction,
  VaultDocument,
} from '@/domain/types';
import { buildSampleData } from './sample';

export type ThemePref = 'dark' | 'light';

export const DEFAULT_REMINDERS: ReminderPrefs = {
  upcomingDays: 7,
  salaryAlerts: true,
  billAlerts: true,
  debtAlerts: true,
  cardAlerts: true,
  goalAlerts: true,
};

export interface Profile {
  name: string;
  hideBalances: boolean;
  theme: ThemePref;
  reminders?: ReminderPrefs;
}

export interface AurumData {
  profile: Profile;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  lots: AssetLot[];
  recurring: Recurring[];
  goals: Goal[];
  goalContributions: GoalContribution[];
  notes: Note[];
  debts: DebtRecord[];
  documents: VaultDocument[];
  prices: PriceMap;
  pricesUpdatedAt?: string;
  priceSource?: PriceSource;
  priceChanges?: PriceChangeMap;
  priceBuying?: PriceMap;
}

type NewTransaction = Omit<Transaction, 'id' | 'createdAt' | 'status'> & { status?: Transaction['status'] };
type NewLot = Omit<AssetLot, 'id' | 'createdAt'>;
type NewRecurring = Omit<Recurring, 'id' | 'createdAt' | 'active' | 'lastGeneratedOn'>;
type NewGoal = Omit<Goal, 'id' | 'createdAt' | 'savedMinor'> & { savedMinor?: number };
type NewAccount = Omit<Account, 'id' | 'createdAt'>;
type NewDebt = Omit<DebtRecord, 'id' | 'payments' | 'createdAt'>;
type NewDebtPayment = Omit<DebtPayment, 'id' | 'totalPaidMinor' | 'createdAt'>;
type NewVaultDocument = Omit<VaultDocument, 'id' | 'uploadedAt' | 'updatedAt'> & { id?: string };

/** Base64 / data URI içeriklerinin AsyncStorage/Zustand içine sızmasını engeller. */
function safeLocalUri(uri?: string): string | undefined {
  if (!uri) return undefined;
  if (uri.startsWith('data:')) return undefined;
  return uri;
}

export interface AurumActions {
  addTransaction: (input: NewTransaction) => Transaction;
  updateTransaction: (id: string, patch: Partial<Omit<Transaction, 'id'>>) => void;
  updateTransactionDeductions: (txId: string, grossMinor: number, deductions: TransactionDeduction[]) => void;
  deleteTransaction: (id: string) => void;

  addAccount: (input: NewAccount) => Account;
  updateAccount: (id: string, patch: Partial<Omit<Account, 'id'>>) => void;
  toggleArchiveAccount: (id: string) => void;
  /** Hesapta işlem varsa silmez. */
  deleteAccount: (id: string) => boolean;

  addLot: (input: NewLot) => AssetLot;
  deleteLot: (id: string) => void;

  addDebt: (input: NewDebt) => DebtRecord;
  addDebtPayment: (debtId: string, payment: NewDebtPayment) => void;
  deleteDebtPayment: (debtId: string, paymentId: string) => void;
  deleteDebt: (debtId: string) => void;

  addRecurring: (input: NewRecurring) => Recurring;
  toggleRecurring: (id: string) => void;
  deleteRecurring: (id: string) => void;
  processRecurring: (today?: ISODate) => number;

  addGoal: (input: NewGoal) => Goal;
  contributeToGoal: (id: string, deltaMinor: number, note?: string) => void;
  deleteGoal: (id: string) => void;

  addNote: (title: string, body: string) => Note;
  updateNote: (id: string, patch: Partial<Pick<Note, 'title' | 'body' | 'pinned'>>) => void;
  deleteNote: (id: string) => void;

  addDocument: (input: NewVaultDocument) => VaultDocument;
  updateDocument: (id: string, patch: Partial<Omit<VaultDocument, 'id' | 'uploadedAt'>>) => void;
  deleteDocument: (id: string) => void;
  attachDocumentToTransaction: (docId: string, txId: string) => void;
  detachDocumentFromTransaction: (docId: string) => void;

  setPrices: (
    prices: PriceMap,
    meta?: {
      source?: PriceSource;
      buying?: PriceMap;
      changes?: PriceChangeMap;
      updatedAt?: string;
    },
  ) => void;
  setProfile: (patch: Partial<Profile>) => void;

  loadSample: () => void;
  resetAll: () => void;
  hydrateFromCloud: (next: AurumData) => void;
}

export type AurumState = AurumData & AurumActions;

export const STORAGE_KEY = 'aurum-data-v1';

let idCounter = 0;
export function uid(prefix = 'id'): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}${idCounter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function extractAurumData(s: AurumData): AurumData {
  return {
    profile: s.profile,
    accounts: s.accounts,
    categories: s.categories,
    transactions: s.transactions,
    lots: s.lots,
    recurring: s.recurring,
    goals: s.goals,
    goalContributions: s.goalContributions,
    notes: s.notes,
    debts: s.debts,
    documents: s.documents,
    prices: s.prices,
    pricesUpdatedAt: s.pricesUpdatedAt,
    priceSource: s.priceSource,
    priceChanges: s.priceChanges,
    priceBuying: s.priceBuying,
  };
}

export function freshData(nowIso: string = new Date().toISOString()): AurumData {
  return {
    profile: { name: '', hideBalances: false, theme: 'dark', reminders: DEFAULT_REMINDERS },
    accounts: [
      { id: 'acc_bank', name: 'Banka Hesabı', kind: 'bank', currency: 'TRY', openingBalanceMinor: 0, createdAt: nowIso },
      { id: 'acc_cash', name: 'Nakit', kind: 'cash', currency: 'TRY', openingBalanceMinor: 0, createdAt: nowIso },
    ],
    categories: DEFAULT_CATEGORIES,
    transactions: [],
    lots: [],
    recurring: [],
    goals: [],
    goalContributions: [],
    notes: [],
    debts: [],
    documents: [],
    prices: SAMPLE_PRICES,
    priceSource: 'sample',
    priceChanges: {},
    priceBuying: {},
  };
}

function isSampleId(id?: string): boolean {
  return Boolean(id && (id.startsWith('sample_') || id.startsWith('rec:sample_')));
}

function hasSampleAccountPreset(accounts: readonly Account[]): boolean {
  return accounts.some(
    (a) =>
      (a.id === 'acc_bank' && a.name === 'Garanti BBVA' && a.openingBalanceMinor === 8_270_000) ||
      (a.id === 'acc_cash' && a.name === 'Nakit Kasa' && a.openingBalanceMinor === 500_000) ||
      (a.id === 'acc_card' && a.name === 'Kredi Kartı' && a.creditLimitMinor === 7_500_000),
  );
}

/** Kaydedilmiş eski demo kayıtlarını temizler; kullanıcının kendi girdiği gerçek verilere dokunmaz. */
export function stripSampleData(data: AurumData): AurumData {
  const transactions = data.transactions.filter((t) => !isSampleId(t.id) && !isSampleId(t.recurringId));
  const lots = data.lots.filter((l) => !isSampleId(l.id));
  const recurring = data.recurring.filter((r) => !isSampleId(r.id));
  const goals = data.goals.filter((g) => !isSampleId(g.id));
  const goalContributions = data.goalContributions.filter((c) => !isSampleId(c.id) && !isSampleId(c.goalId));
  const notes = data.notes.filter((n) => !isSampleId(n.id));
  const debts = data.debts.filter((d) => !isSampleId(d.id));
  const documents = data.documents.filter((d) => !isSampleId(d.id));

  const removedAnySample =
    transactions.length !== data.transactions.length ||
    lots.length !== data.lots.length ||
    recurring.length !== data.recurring.length ||
    goals.length !== data.goals.length ||
    goalContributions.length !== data.goalContributions.length ||
    notes.length !== data.notes.length ||
    debts.length !== data.debts.length ||
    documents.length !== data.documents.length;

  const hasAnyRealRecords =
    transactions.length > 0 ||
    lots.length > 0 ||
    recurring.length > 0 ||
    goals.length > 0 ||
    notes.length > 0 ||
    debts.length > 0 ||
    documents.length > 0;

  const accounts =
    !hasAnyRealRecords && (removedAnySample || hasSampleAccountPreset(data.accounts))
      ? freshData().accounts
      : data.accounts;

  return {
    ...data,
    accounts,
    transactions,
    lots,
    recurring,
    goals,
    goalContributions,
    notes,
    debts,
    documents,
  };
}

export function createAurumStore(storage: StateStorage) {
  return createStore<AurumState>()(
    persist(
      (set, get) => ({
        ...freshData(),

        addTransaction: (input) => {
          const tx: Transaction = {
            ...input,
            status: input.status ?? 'done',
            id: uid('tx'),
            createdAt: new Date().toISOString(),
          };
          set((s) => ({ transactions: [tx, ...s.transactions] }));
          return tx;
        },
        updateTransaction: (id, patch) =>
          set((s) => ({ transactions: s.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
        updateTransactionDeductions: (txId, grossMinor, deductions) =>
          set((s) => {
            const { netMinor } = computeNetFromDeductions(grossMinor, deductions);
            return {
              transactions: s.transactions.map((t) =>
                t.id === txId
                  ? {
                      ...t,
                      grossMinor,
                      deductions: deductions.length > 0 ? deductions : undefined,
                      amountMinor: netMinor,
                    }
                  : t,
              ),
            };
          }),
        deleteTransaction: (id) =>
          set((s) => ({
            transactions: s.transactions.filter((t) => t.id !== id),
            // İşlem silinirse belge kasada korunur, sadece bağlantı kopar.
            documents: s.documents.map((d) =>
              d.transactionId === id ? { ...d, transactionId: undefined, updatedAt: new Date().toISOString() } : d,
            ),
          })),

        addAccount: (input) => {
          const acc: Account = { ...input, id: uid('acc'), createdAt: new Date().toISOString() };
          set((s) => ({ accounts: [...s.accounts, acc] }));
          return acc;
        },
        updateAccount: (id, patch) =>
          set((s) => ({ accounts: s.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)) })),
        toggleArchiveAccount: (id) =>
          set((s) => ({
            accounts: s.accounts.map((a) => (a.id === id ? { ...a, archived: !a.archived } : a)),
          })),
        deleteAccount: (id) => {
          const s = get();
          const used =
            s.transactions.some((t) => t.accountId === id || t.toAccountId === id) ||
            s.lots.some((l) => l.fundingAccountId === id) ||
            s.recurring.some((r) => r.accountId === id) ||
            s.debts.some((d) => d.payments.some((p) => p.fundingAccountId === id));
          if (used || s.accounts.length <= 1) return false;
          set({ accounts: s.accounts.filter((a) => a.id !== id) });
          return true;
        },

        addLot: (input) => {
          const lot: AssetLot = { ...input, id: uid('lot'), createdAt: new Date().toISOString() };
          set((s) => ({ lots: [lot, ...s.lots] }));
          return lot;
        },
        deleteLot: (id) => set((s) => ({ lots: s.lots.filter((l) => l.id !== id) })),

        addDebt: (input) => {
          const debt: DebtRecord = {
            ...input,
            id: uid('debt'),
            payments: [],
            createdAt: new Date().toISOString(),
          };
          set((s) => ({ debts: [debt, ...s.debts] }));
          return debt;
        },
        addDebtPayment: (debtId, payment) =>
          set((s) => ({
            debts: s.debts.map((d) => {
              if (d.id !== debtId) return d;
              const totalPaidMinor =
                d.unit === 'TRY'
                  ? payment.unitPriceMinor
                  : Math.round(payment.quantity * payment.unitPriceMinor);
              const entry: DebtPayment = {
                ...payment,
                id: uid('dp'),
                totalPaidMinor,
                createdAt: new Date().toISOString(),
              };
              return { ...d, payments: [entry, ...d.payments] };
            }),
          })),
        deleteDebtPayment: (debtId, paymentId) =>
          set((s) => ({
            debts: s.debts.map((d) =>
              d.id === debtId
                ? { ...d, payments: d.payments.filter((p) => p.id !== paymentId) }
                : d,
            ),
          })),
        deleteDebt: (debtId) => set((s) => ({ debts: s.debts.filter((d) => d.id !== debtId) })),

        addRecurring: (input) => {
          const rule: Recurring = { ...input, id: uid('rec'), active: true, createdAt: new Date().toISOString() };
          set((s) => ({ recurring: [rule, ...s.recurring] }));
          get().processRecurring();
          return rule;
        },
        toggleRecurring: (id) =>
          set((s) => ({ recurring: s.recurring.map((r) => (r.id === id ? { ...r, active: !r.active } : r)) })),
        deleteRecurring: (id) => set((s) => ({ recurring: s.recurring.filter((r) => r.id !== id) })),
        processRecurring: (today = todayISO()) => {
          const s = get();
          const existing = new Set(s.transactions.map((t) => t.id));
          const run = generateDueTransactions(s.recurring, existing, today);
          const changed =
            run.transactions.length > 0 ||
            run.rules.some(
              (r, i) =>
                r.lastGeneratedOn !== s.recurring[i]?.lastGeneratedOn || r.active !== s.recurring[i]?.active,
            );
          if (!changed) return 0;
          set({ transactions: [...run.transactions, ...s.transactions], recurring: run.rules });
          return run.transactions.length;
        },

        addGoal: (input) => {
          const goal: Goal = { savedMinor: 0, ...input, id: uid('goal'), createdAt: new Date().toISOString() };
          set((s) => ({ goals: [goal, ...s.goals] }));
          return goal;
        },
        contributeToGoal: (id, deltaMinor, note) =>
          set((s) => {
            const target = s.goals.find((g) => g.id === id);
            if (!target) return s;
            const nextSaved = Math.max(0, target.savedMinor + deltaMinor);
            const appliedDelta = nextSaved - target.savedMinor;
            const entry: GoalContribution | null =
              appliedDelta !== 0
                ? {
                    id: uid('gc'),
                    goalId: id,
                    deltaMinor: appliedDelta,
                    occurredOn: todayISO(),
                    note,
                    createdAt: new Date().toISOString(),
                  }
                : null;
            return {
              goals: s.goals.map((g) => (g.id === id ? { ...g, savedMinor: nextSaved } : g)),
              goalContributions: entry ? [entry, ...s.goalContributions] : s.goalContributions,
            };
          }),
        deleteGoal: (id) =>
          set((s) => ({
            goals: s.goals.filter((g) => g.id !== id),
            goalContributions: s.goalContributions.filter((c) => c.goalId !== id),
          })),

        addNote: (title, body) => {
          const now = new Date().toISOString();
          const note: Note = { id: uid('note'), title, body, pinned: false, createdAt: now, updatedAt: now };
          set((s) => ({ notes: [note, ...s.notes] }));
          return note;
        },
        updateNote: (id, patch) =>
          set((s) => ({
            notes: s.notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n)),
          })),
        deleteNote: (id) => set((s) => ({ notes: s.notes.filter((n) => n.id !== id) })),

        addDocument: (input) => {
          const now = new Date().toISOString();
          const doc: VaultDocument = {
            ...input,
            id: input.id ?? uid('doc'),
            localUri: safeLocalUri(input.localUri),
            uploadedAt: now,
            updatedAt: now,
          };
          set((s) => ({ documents: [doc, ...s.documents] }));
          return doc;
        },
        updateDocument: (id, patch) =>
          set((s) => ({
            documents: s.documents.map((d) =>
              d.id === id
                ? {
                    ...d,
                    ...patch,
                    localUri: patch.localUri !== undefined ? safeLocalUri(patch.localUri) : d.localUri,
                    updatedAt: new Date().toISOString(),
                  }
                : d,
            ),
          })),
        deleteDocument: (id) => set((s) => ({ documents: s.documents.filter((d) => d.id !== id) })),
        attachDocumentToTransaction: (docId, txId) =>
          set((s) => ({
            documents: s.documents.map((d) =>
              d.id === docId ? { ...d, transactionId: txId, updatedAt: new Date().toISOString() } : d,
            ),
          })),
        detachDocumentFromTransaction: (docId) =>
          set((s) => ({
            documents: s.documents.map((d) =>
              d.id === docId ? { ...d, transactionId: undefined, updatedAt: new Date().toISOString() } : d,
            ),
          })),

        setPrices: (prices, meta) =>
          set({
            prices,
            pricesUpdatedAt: meta?.updatedAt ?? new Date().toISOString(),
            priceSource: meta?.source ?? 'live',
            priceChanges: meta?.changes ?? {},
            priceBuying: meta?.buying ?? {},
          }),
        setProfile: (patch) => set((s) => ({ profile: { ...s.profile, ...patch } })),

        loadSample: () => {
          const keep = get().profile;
          set({
            ...buildSampleData(),
            priceSource: 'sample',
            priceChanges: {},
            priceBuying: {},
            profile: { ...keep, name: keep.name || 'Melih' },
          });
          get().processRecurring();
        },
        resetAll: () => {
          const keep = get().profile;
          set({ ...freshData(), profile: { ...keep } });
        },
        hydrateFromCloud: (next) => set(extractAurumData(next)),
      }),
      {
        name: STORAGE_KEY,
        version: 3,
        migrate: (persisted, version) => {
          const data = (persisted ?? {}) as Partial<AurumData>;
          const base: AurumData = {
            ...freshData(),
            ...data,
            documents: Array.isArray(data.documents) ? data.documents : [],
            goalContributions: Array.isArray(data.goalContributions) ? data.goalContributions : [],
            priceSource: data.priceSource === 'live' ? 'live' : 'sample',
            priceChanges: data.priceChanges && typeof data.priceChanges === 'object' ? data.priceChanges : {},
            priceBuying: data.priceBuying && typeof data.priceBuying === 'object' ? data.priceBuying : {},
          };
          return version < 3 ? stripSampleData(base) : base;
        },
        storage: createJSONStorage(() => storage),
        partialize: (s): AurumData => extractAurumData(s),
      },
    ),
  );
}
