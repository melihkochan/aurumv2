import { describe, expect, it } from 'vitest';
import { accountBalances, monthlyCashflow } from '@/domain/engine';
import { monthKey, todayISO } from '@/domain/dates';
import { createAurumStore, extractAurumData, stripSampleData } from '../createAurumStore';

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

describe('Aurum store', () => {
  it('temiz başlar: hesaplar var, işlem yok', () => {
    const s = createAurumStore(memoryStorage()).getState();
    expect(s.accounts).toHaveLength(2);
    expect(s.transactions).toHaveLength(0);
    expect(s.categories.length).toBeGreaterThan(10);
  });

  it('gelir ekleyince bakiye artar, silince geri döner', () => {
    const store = createAurumStore(memoryStorage());
    const tx = store.getState().addTransaction({
      kind: 'income', amountMinor: 5_770_000, accountId: 'acc_bank', categoryId: 'salary', occurredOn: todayISO(),
    });
    const s1 = store.getState();
    expect(accountBalances(s1.accounts, s1.transactions).acc_bank).toBe(5_770_000);
    s1.deleteTransaction(tx.id);
    const s2 = store.getState();
    expect(accountBalances(s2.accounts, s2.transactions).acc_bank).toBe(0);
  });

  it('işlemi olan hesabı silmez', () => {
    const store = createAurumStore(memoryStorage());
    store.getState().addTransaction({ kind: 'expense', amountMinor: 1000, accountId: 'acc_cash', occurredOn: todayISO() });
    expect(store.getState().deleteAccount('acc_cash')).toBe(false);
    expect(store.getState().deleteAccount('acc_bank')).toBe(true);
  });

  it('tekrarlayan kural eklenince vadesi gelenler işlem olur, ikinci çalıştırma yenisini üretmez', () => {
    const store = createAurumStore(memoryStorage());
    store.getState().addRecurring({
      kind: 'income', name: 'Maaş', amountMinor: 1_000_000, accountId: 'acc_bank', frequency: 'monthly',
      dayOfMonth: 1, startOn: '2026-01-01',
    });
    const count = store.getState().transactions.length;
    expect(count).toBeGreaterThan(0);
    expect(store.getState().processRecurring()).toBe(0);
    expect(store.getState().transactions).toHaveLength(count);
  });

  it('örnek veriyi yükler ve sıfırlar', () => {
    const store = createAurumStore(memoryStorage());
    store.getState().loadSample();
    const s = store.getState();
    expect(s.goals).toHaveLength(3);
    expect(s.lots.length).toBeGreaterThan(0);
    const cf = monthlyCashflow(s.transactions, monthKey(todayISO()));
    expect(cf.expenseMinor).toBeGreaterThan(0);
    s.resetAll();
    expect(store.getState().transactions).toHaveLength(0);
    expect(store.getState().goals).toHaveLength(0);
  });

  it('hedefe katkı yapar, sıfırın altına düşmez', () => {
    const store = createAurumStore(memoryStorage());
    const g = store.getState().addGoal({ title: 'Tatil', icon: 'Plane', targetMinor: 1_000_000 });
    store.getState().contributeToGoal(g.id, 250_000);
    expect(store.getState().goals[0]!.savedMinor).toBe(250_000);
    store.getState().contributeToGoal(g.id, -999_999);
    expect(store.getState().goals[0]!.savedMinor).toBe(0);
  });

  it('maaş kesintilerini günceller ve altın borcu parçalı ödemesini işler', () => {
    const store = createAurumStore(memoryStorage());
    const tx = store.getState().addTransaction({
      kind: 'income',
      amountMinor: 7_500_000,
      grossMinor: 7_500_000,
      accountId: 'acc_bank',
      categoryId: 'salary',
      occurredOn: todayISO(),
    });
    store.getState().updateTransactionDeductions(tx.id, 5_770_000, [
      { id: 'd1', label: 'İcra', amountMinor: 1_450_000 },
      { id: 'd2', label: 'BES', amountMinor: 280_000 },
    ]);
    const updatedTx = store.getState().transactions[0]!;
    expect(updatedTx.amountMinor).toBe(5_770_000);
    expect(updatedTx.grossMinor).toBe(7_500_000);
    expect(updatedTx.deductions).toHaveLength(2);

    const debt = store.getState().addDebt({
      direction: 'owe',
      personName: 'Abim',
      unit: 'quarterGold',
      totalAmount: 7,
    });
    store.getState().addDebtPayment(debt.id, {
      quantity: 2,
      unitPriceMinor: 845_000,
      occurredOn: todayISO(),
      fundingAccountId: 'acc_bank',
      note: 'Kuyumcu',
    });
    const savedDebt = store.getState().debts[0]!;
    expect(savedDebt.payments).toHaveLength(1);
    expect(savedDebt.payments[0]!.totalPaidMinor).toBe(1_690_000);

    const bal = accountBalances(
      store.getState().accounts,
      store.getState().transactions,
      store.getState().lots,
      store.getState().debts,
    );
    expect(bal.acc_bank).toBe(5_770_000 - 1_690_000);
  });

  it('v3 göçünde demo kayıtlarını sıfırlar, kullanıcının gerçek verilerini korur', () => {
    const store = createAurumStore(memoryStorage());
    store.getState().setProfile({ name: 'Melih', theme: 'light' });
    store.getState().loadSample();

    const cleaned = stripSampleData(extractAurumData(store.getState()));
    expect(cleaned.transactions).toHaveLength(0);
    expect(cleaned.lots).toHaveLength(0);
    expect(cleaned.debts).toHaveLength(0);
    expect(cleaned.goals).toHaveLength(0);
    expect(cleaned.notes).toHaveLength(0);
    expect(cleaned.documents).toHaveLength(0);
    expect(cleaned.accounts).toHaveLength(2);
    expect(cleaned.accounts[0]!.openingBalanceMinor).toBe(0);
    expect(cleaned.profile.name).toBe('Melih');
    expect(cleaned.profile.theme).toBe('light');

    // Gerçek işlem eklenmişse yalnızca sample_* kayıtlar temizlenir, gerçek işlem korunur
    store.getState().addTransaction({
      kind: 'expense',
      amountMinor: 25_000,
      accountId: 'acc_bank',
      note: 'Gerçek kahve',
      occurredOn: todayISO(),
    });
    const mixed = stripSampleData(extractAurumData(store.getState()));
    expect(mixed.transactions).toHaveLength(1);
    expect(mixed.transactions[0]!.note).toBe('Gerçek kahve');
  });
});
