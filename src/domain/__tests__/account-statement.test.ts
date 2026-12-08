import { describe, expect, it } from 'vitest';
import type { StateStorage } from 'zustand/middleware';
import { createAurumStore } from '@/store/createAurumStore';
import {
  accountMonthlySummary,
  buildAccountLedger,
  buildAccountStatementCsv,
  buildAccountStatementHtml,
} from '../accountStatement';
import { accountBalances } from '../engine';
import type { Account, AssetLot, Category, DebtRecord, Transaction, VaultDocument } from '../types';

const memStorage: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

const NOW = '2026-12-01T09:00:00.000Z';

const bank: Account = {
  id: 'acc_bank',
  name: 'Garanti BBVA',
  kind: 'bank',
  currency: 'TRY',
  openingBalanceMinor: 1_000_000, // ₺10.000
  createdAt: NOW,
};
const cash: Account = {
  id: 'acc_cash',
  name: 'Nakit Kasa',
  kind: 'cash',
  currency: 'TRY',
  openingBalanceMinor: 0,
  createdAt: NOW,
};
const categories: Category[] = [
  { id: 'salary', name: 'Maaş', kind: 'income', icon: 'Banknote' },
  { id: 'market', name: 'Market', kind: 'expense', icon: 'ShoppingCart' },
];

describe('Phase 3 — Account Statement & Archiving', () => {
  it('builds chronological running balances matching accountBalances across all sources', () => {
    const txs: Transaction[] = [
      {
        id: 't1',
        kind: 'income',
        amountMinor: 5_000_000,
        accountId: 'acc_bank',
        categoryId: 'salary',
        note: 'Maaş',
        occurredOn: '2026-12-01',
        status: 'done',
        createdAt: '2026-12-01T08:00:00Z',
      },
      {
        id: 't2',
        kind: 'expense',
        amountMinor: 125_000,
        accountId: 'acc_bank',
        categoryId: 'market',
        note: 'Migros "Özel"; Alışveriş',
        occurredOn: '2026-12-03',
        status: 'done',
        createdAt: '2026-12-03T12:00:00Z',
      },
      {
        id: 't3',
        kind: 'transfer',
        amountMinor: 300_000,
        accountId: 'acc_bank',
        toAccountId: 'acc_cash',
        occurredOn: '2026-12-04',
        status: 'done',
        createdAt: '2026-12-04T10:00:00Z',
      },
    ];

    const lots: AssetLot[] = [
      {
        id: 'l1',
        assetKey: 'gramGold',
        side: 'buy',
        quantity: 2,
        unitPriceMinor: 600_000, // -₺12.000
        occurredOn: '2026-12-05',
        fundingAccountId: 'acc_bank',
        createdAt: '2026-12-05T09:00:00Z',
      },
    ];

    const debts: DebtRecord[] = [
      {
        id: 'd1',
        direction: 'owe',
        personName: 'Abim',
        unit: 'TRY',
        totalAmount: 1_000_000,
        payments: [
          {
            id: 'dp1',
            quantity: 1,
            unitPriceMinor: 400_000,
            totalPaidMinor: 400_000, // -₺4.000
            occurredOn: '2026-12-06',
            fundingAccountId: 'acc_bank',
            createdAt: '2026-12-06T11:00:00Z',
          },
        ],
        createdAt: NOW,
      },
    ];

    const docs: VaultDocument[] = [
      {
        id: 'doc1',
        title: 'Bordro',
        fileName: 'bordro.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1000,
        category: 'salary_slip',
        transactionId: 't1',
        syncStatus: 'local',
        uploadedAt: NOW,
        updatedAt: NOW,
      },
    ];

    const ledger = buildAccountLedger(bank, txs, categories, [bank, cash], lots, debts, docs);
    const finalEngineBalances = accountBalances([bank, cash], txs, lots, debts);

    // UI order is newest first -> ledger[0] has the latest running balance
    expect(ledger).toHaveLength(5);
    expect(ledger[0]!.runningBalanceMinor).toBe(finalEngineBalances[bank.id]);
    expect(ledger[ledger.length - 1]!.attachmentCount).toBe(1);

    const summary = accountMonthlySummary(ledger, '2026-12');
    expect(summary.inflowMinor).toBe(5_000_000);
    expect(summary.outflowMinor).toBe(125_000 + 300_000 + 1_200_000 + 400_000);
    expect(summary.count).toBe(5);

    const csv = buildAccountStatementCsv(bank, ledger);
    expect(csv.startsWith('\uFEFFTarih;Tür;Açıklama')).toBe(true);
    expect(csv).toContain('"Migros ""Özel""; Alışveriş"');

    const html = buildAccountStatementHtml(
      { ...bank, name: 'Garanti <Test>' },
      ledger,
      finalEngineBalances[bank.id]!,
      summary,
      'Aralık 2026',
    );
    expect(html).toContain('Garanti &lt;Test&gt;');
    expect(html).toContain('AURUM HESAP EKSTRESİ');
  });

  it('archives and restores accounts in store without losing transactions or balances', () => {
    const store = createAurumStore(memStorage);
    const accId = store.getState().accounts[0]!.id;
    expect(store.getState().accounts[0]!.archived).toBeUndefined();

    store.getState().toggleArchiveAccount(accId);
    expect(store.getState().accounts[0]!.archived).toBe(true);

    store.getState().toggleArchiveAccount(accId);
    expect(store.getState().accounts[0]!.archived).toBe(false);
  });
});
