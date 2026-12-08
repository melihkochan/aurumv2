import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '@/domain/categories';
import {
  applyCloudSnapshotToLocal,
  computeSyncFingerprint,
  isLocalDataPristine,
  mapRemoteRowsToCloudSnapshot,
  mergeCloudAndLocalData,
  type RawCloudTables,
} from '../cloudSync';
import { DEFAULT_REMINDERS, freshData } from '@/store/createAurumStore';

describe('Cloud Sync pure domain engine', () => {
  it('detects pristine initial store state vs user-modified state', () => {
    const fresh = freshData('2026-12-08T10:00:00.000Z');
    expect(isLocalDataPristine(fresh)).toBe(true);

    const editedBalance = {
      ...fresh,
      accounts: fresh.accounts.map((a, i) => (i === 0 ? { ...a, openingBalanceMinor: 10_000 } : a)),
    };
    expect(isLocalDataPristine(editedBalance)).toBe(false);

    const editedName = {
      ...fresh,
      profile: { ...fresh.profile, name: 'Melih' },
    };
    expect(isLocalDataPristine(editedName)).toBe(false);
  });

  it('keeps sync fingerprint stable across live price updates and transient doc states', () => {
    const base = freshData('2026-12-08T10:00:00.000Z');
    const fp1 = computeSyncFingerprint(base);

    const withLivePrices = {
      ...base,
      prices: { ...base.prices, gramGold: 999_999 },
      pricesUpdatedAt: '2026-12-08T12:00:00.000Z',
      priceSource: 'live' as const,
      documents: [
        {
          id: 'doc_1',
          title: 'Dekont',
          fileName: 'dekont.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1200,
          category: 'receipt' as const,
          syncStatus: 'local' as const,
          localUri: 'file:///tmp/dekont.pdf',
          uploadedAt: '2026-12-08T10:00:00.000Z',
          updatedAt: '2026-12-08T10:00:00.000Z',
        },
      ],
    };
    const fpDocLocal = computeSyncFingerprint(withLivePrices);

    const withDocError = {
      ...withLivePrices,
      documents: [
        {
          ...withLivePrices.documents[0]!,
          syncStatus: 'error' as const,
          uploadError: 'Ağ hatası',
        },
      ],
    };
    expect(fpDocLocal).toBe(computeSyncFingerprint(withDocError));

    const onlyPriceChanged = {
      ...base,
      prices: { ...base.prices, usd: 5_200 },
      priceSource: 'live' as const,
    };
    expect(computeSyncFingerprint(onlyPriceChanged)).toBe(fp1);

    const withNewTx = {
      ...base,
      transactions: [
        {
          id: 'tx_1',
          kind: 'expense' as const,
          amountMinor: 50_000,
          accountId: 'acc_bank',
          occurredOn: '2026-12-08',
          status: 'done' as const,
          createdAt: '2026-12-08T10:00:00.000Z',
        },
      ],
    };
    expect(computeSyncFingerprint(withNewTx)).not.toBe(fp1);
  });

  it('maps remote PostgreSQL stringified BIGINT/NUMERIC rows and UUID foreign keys cleanly', () => {
    const raw: RawCloudTables = {
      profiles: [{ id: 'u1', display_name: 'Melih' }],
      user_preferences: [{ user_id: 'u1', theme: 'light', hide_balances: true }],
      accounts: [
        {
          id: 'uuid-acc-1',
          client_id: 'acc_bank',
          name: 'Garanti',
          kind: 'bank',
          currency: 'TRY',
          opening_balance_minor: '150000',
          created_at: '2026-12-01T10:00:00Z',
        },
      ],
      recurring_transactions: [
        {
          id: 'uuid-rec-1',
          client_id: 'rec_1',
          kind: 'expense',
          name: 'Kira',
          amount_minor: '1800000',
          account_id: 'uuid-acc-1',
          category_id: 'rent',
          frequency: 'monthly',
          day_of_month: 5,
          start_on: '2026-12-05',
          end_on: null,
          installments_total: null,
          last_generated_on: null,
          active: true,
          created_at: '2026-12-01T10:00:00Z',
        },
      ],
      transactions: [
        {
          id: 'uuid-tx-1',
          client_id: 'tx_1',
          kind: 'income',
          amount_minor: '5770000',
          gross_minor: '7500000',
          deductions: [{ id: 'd1', label: 'BES', amountMinor: 280000 }],
          account_id: 'uuid-acc-1',
          to_account_id: null,
          category_id: 'salary',
          note: 'Maaş',
          occurred_on: '2026-12-01',
          status: 'done',
          recurring_id: 'uuid-rec-1',
          created_at: '2026-12-01T10:00:00Z',
        },
      ],
      asset_lots: [
        {
          id: 'uuid-lot-1',
          client_id: 'lot_1',
          asset_key: 'quarterGold',
          side: 'buy',
          quantity: '2.500000',
          unit_price_minor: '810000',
          occurred_on: '2026-12-02',
          note: 'Kuyumcu',
          funding_account_id: 'uuid-acc-1',
          created_at: '2026-12-02T10:00:00Z',
        },
      ],
      debts: [
        {
          id: 'uuid-debt-1',
          client_id: 'debt_1',
          direction: 'owe',
          person_name: 'Abim',
          unit: 'quarterGold',
          total_amount: '7',
          due_on: '2027-01-15',
          note: null,
          created_at: '2026-12-03T10:00:00Z',
        },
      ],
      debt_payments: [
        {
          id: 'uuid-dp-1',
          debt_id: 'uuid-debt-1',
          client_id: 'dp_1',
          quantity: '1',
          unit_price_minor: '830000',
          total_paid_minor: '830000',
          occurred_on: '2026-12-04',
          funding_account_id: 'uuid-acc-1',
          note: 'İlk parça',
          created_at: '2026-12-04T10:00:00Z',
        },
      ],
      goals: [
        {
          id: 'uuid-goal-1',
          client_id: 'goal_1',
          title: 'Tatil',
          icon: 'Plane',
          target_minor: '3000000',
          saved_minor: '500000',
          target_on: null,
          created_at: '2026-12-01T10:00:00Z',
        },
      ],
      goal_contributions: [
        {
          id: 'uuid-gc-1',
          goal_id: 'uuid-goal-1',
          client_id: 'gc_1',
          delta_minor: '500000',
          occurred_on: '2026-12-05',
          note: 'Başlangıç',
          created_at: '2026-12-05T10:00:00Z',
        },
      ],
      notes: [
        {
          id: 'uuid-note-1',
          client_id: 'note_1',
          title: 'Hatırlatma',
          body: 'Kira ödenecek',
          pinned: true,
          created_at: '2026-12-01T10:00:00Z',
          updated_at: '2026-12-01T10:00:00Z',
        },
      ],
      documents: [
        {
          id: 'uuid-doc-1',
          client_id: 'doc_1',
          title: 'Bordro',
          file_name: 'bordro.pdf',
          mime_type: 'application/pdf',
          size_bytes: '204800',
          category: 'salary_slip',
          storage_path: 'u1/documents/doc_1/bordro.pdf',
          checksum_sha256: null,
          sync_status: 'synced',
          created_at: '2026-12-01T10:00:00Z',
          updated_at: '2026-12-01T10:00:00Z',
        },
      ],
      transaction_attachments: [
        {
          id: 'uuid-att-1',
          transaction_id: 'uuid-tx-1',
          document_id: 'uuid-doc-1',
        },
      ],
    };

    const snap = mapRemoteRowsToCloudSnapshot(raw);
    expect(snap.hasData).toBe(true);
    expect(snap.profileName).toBe('Melih');
    expect(snap.theme).toBe('light');
    expect(snap.hideBalances).toBe(true);
    expect(snap.accounts[0]!.openingBalanceMinor).toBe(150_000);
    expect(snap.transactions[0]!.accountId).toBe('acc_bank');
    expect(snap.transactions[0]!.recurringId).toBe('rec_1');
    expect(snap.lots[0]!.quantity).toBe(2.5);
    expect(snap.lots[0]!.fundingAccountId).toBe('acc_bank');
    expect(snap.debts[0]!.payments).toHaveLength(1);
    expect(snap.debts[0]!.payments[0]!.totalPaidMinor).toBe(830_000);
    expect(snap.goalContributions[0]!.goalId).toBe('goal_1');
    expect(snap.documents[0]!.transactionId).toBe('tx_1');
    expect(snap.documents[0]!.syncStatus).toBe('synced');

    // applyCloudSnapshotToLocal preserves local categories, prices, reminders, and localUri
    const local = freshData('2026-12-08T10:00:00.000Z');
    local.profile.reminders = { ...DEFAULT_REMINDERS, upcomingDays: 14 };
    local.prices = { ...local.prices, gramGold: 620_000 };
    local.accounts[0] = { ...local.accounts[0]!, creditLimitMinor: 5_000_000, paymentDueDay: 18 };
    local.documents = [
      {
        id: 'doc_1',
        title: 'Bordro',
        fileName: 'bordro.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 204800,
        category: 'salary_slip',
        localUri: 'file:///cached/bordro.pdf',
        syncStatus: 'local',
        uploadedAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
      },
    ];

    const applied = applyCloudSnapshotToLocal(local, snap);
    expect(applied.categories).toBe(DEFAULT_CATEGORIES);
    expect(applied.prices.gramGold).toBe(620_000);
    expect(applied.profile.reminders?.upcomingDays).toBe(14);
    expect(applied.accounts[0]!.creditLimitMinor).toBe(5_000_000);
    expect(applied.accounts[0]!.paymentDueDay).toBe(18);
    expect(applied.documents[0]!.localUri).toBe('file:///cached/bordro.pdf');
    expect(applied.documents[0]!.storagePath).toBe('u1/documents/doc_1/bordro.pdf');
  });

  it('merges offline local records and cloud records without duplicates or data loss', () => {
    const local = freshData('2026-12-08T10:00:00.000Z');
    local.lots = [
      {
        id: 'lot_local_offline',
        assetKey: 'gramGold',
        side: 'buy',
        quantity: 3,
        unitPriceMinor: 615_000,
        occurredOn: '2026-12-08',
        createdAt: '2026-12-08T10:00:00Z',
      },
    ];
    local.debts = [
      {
        id: 'debt_shared',
        direction: 'owe',
        personName: 'Abim',
        unit: 'quarterGold',
        totalAmount: 7,
        payments: [
          {
            id: 'dp_local',
            quantity: 1,
            unitPriceMinor: 840_000,
            totalPaidMinor: 840_000,
            occurredOn: '2026-12-08',
            createdAt: '2026-12-08T11:00:00Z',
          },
        ],
        createdAt: '2026-12-01T10:00:00Z',
      },
    ];

    const cloud = mapRemoteRowsToCloudSnapshot({
      profiles: [{ id: 'u1', display_name: 'Melih' }],
      user_preferences: [],
      accounts: [
        {
          id: 'uuid-acc-card',
          client_id: 'acc_card',
          name: 'Kredi Kartı',
          kind: 'card',
          currency: 'TRY',
          opening_balance_minor: '0',
          created_at: '2026-12-02T10:00:00Z',
        },
      ],
      recurring_transactions: [],
      transactions: [],
      asset_lots: [
        {
          id: 'uuid-lot-cloud',
          client_id: 'lot_cloud',
          asset_key: 'usd',
          side: 'buy',
          quantity: '100',
          unit_price_minor: '5100',
          occurred_on: '2026-12-05',
          note: null,
          funding_account_id: null,
          created_at: '2026-12-05T10:00:00Z',
        },
      ],
      debts: [
        {
          id: 'uuid-debt-shared',
          client_id: 'debt_shared',
          direction: 'owe',
          person_name: 'Abim',
          unit: 'quarterGold',
          total_amount: '7',
          due_on: null,
          note: null,
          created_at: '2026-12-01T10:00:00Z',
        },
      ],
      debt_payments: [
        {
          id: 'uuid-dp-cloud',
          debt_id: 'uuid-debt-shared',
          client_id: 'dp_cloud',
          quantity: '1',
          unit_price_minor: '815000',
          total_paid_minor: '815000',
          occurred_on: '2026-12-02',
          funding_account_id: null,
          note: null,
          created_at: '2026-12-02T10:00:00Z',
        },
      ],
      goals: [],
      goal_contributions: [],
      notes: [],
      documents: [],
      transaction_attachments: [],
    });

    const merged = mergeCloudAndLocalData(local, cloud);
    expect(merged.accounts.map((a) => a.id)).toEqual(['acc_card', 'acc_bank', 'acc_cash']);
    expect(merged.lots.map((l) => l.id).sort()).toEqual(['lot_cloud', 'lot_local_offline']);
    expect(merged.debts).toHaveLength(1);
    expect(merged.debts[0]!.payments.map((p) => p.id)).toEqual(['dp_local', 'dp_cloud']);
  });
});
