import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '@/domain/categories';
import {
  accountBalances,
  categoryBreakdown,
  computeGrossFromNet,
  computeHoldings,
  monthlyCashflow,
  monthlyOutflowBreakdown,
  subcategoryBreakdown,
} from '@/domain/engine';
import {
  type CloudSnapshot,
  applyCloudSnapshotToLocal,
  computeSyncFingerprint,
  mapRemoteRowsToCloudSnapshot,
  mergeCloudAndLocalData,
} from '@/domain/cloudSync';
import { todayISO } from '@/domain/dates';
import { createNotificationDeduper, notificationContentKey } from '@/domain/notificationDedupe';
import { evaluateTriggeredPriceAlerts } from '@/domain/priceAlerts';
import { parseQrPayload } from '@/domain/qr';
import { sha256Hex } from '@/domain/sha256';
import { createAurumStore, extractAurumData } from '@/store/createAurumStore';
import type { StateStorage } from 'zustand/middleware';

function memoryStorage(): StateStorage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => {
      m.set(k, v);
    },
    removeItem: (k) => {
      m.delete(k);
    },
  };
}

describe('Aurum v3 Upgrades', () => {
  it('net maaşı koruyup icra/SGK kesintilerini brüt hesaplamak için kullanır', () => {
    const res = computeGrossFromNet(3_176_400, [
      { id: 'd1', label: 'İcra Kesintisi', amountMinor: 500_000 },
      { id: 'd2', label: 'BES', amountMinor: 120_000 },
    ]);
    expect(res.totalDeductionsMinor).toBe(620_000);
    expect(res.grossMinor).toBe(3_796_400);
  });

  it('alt kategori ve market fişi satırlarını analizde doğru kırar', () => {
    const month = todayISO().slice(0, 7);
    const items = subcategoryBreakdown(
      [
        {
          id: 'tx_1',
          kind: 'expense',
          amountMinor: 15_000,
          accountId: 'acc_bank',
          categoryId: 'market',
          subcategory: 'Genel Market',
          lineItems: [
            { id: 'li_1', label: 'Ekmek', amountMinor: 6_000 },
            { id: 'li_2', label: 'Kola', amountMinor: 5_500 },
          ],
          occurredOn: `${month}-10`,
          status: 'done',
          createdAt: '2026-12-10T10:00:00Z',
        },
        {
          id: 'tx_2',
          kind: 'expense',
          amountMinor: 45_000,
          accountId: 'acc_bank',
          categoryId: 'bill',
          subcategory: 'İnternet',
          occurredOn: `${month}-11`,
          status: 'done',
          createdAt: '2026-12-11T10:00:00Z',
        },
      ],
      month,
      'market',
    );
    expect(items.find((x) => x.label === 'Ekmek')?.amountMinor).toBe(6_000);
    expect(items.find((x) => x.label === 'Kola')?.amountMinor).toBe(5_500);
    expect(items.find((x) => x.label === 'Genel Market')?.amountMinor).toBe(3_500);
  });

  it('altın borcu portföyden ödendiğinde portföyü düşer, bankayı çift düşmez', () => {
    const store = createAurumStore(memoryStorage());
    const today = todayISO();
    const month = today.slice(0, 7);

    store.getState().addTransaction({
      kind: 'income',
      amountMinor: 5_000_000,
      accountId: 'acc_bank',
      categoryId: 'salary',
      occurredOn: today,
    });

    // Kullanıcı bankadan 2 adet çeyrek altın alır
    store.getState().addLot({
      assetKey: 'quarterGold',
      side: 'buy',
      quantity: 2,
      unitPriceMinor: 900_000,
      occurredOn: today,
      fundingAccountId: 'acc_bank',
    });

    const debt = store.getState().addDebt({
      direction: 'owe',
      personName: 'Abim',
      unit: 'quarterGold',
      totalAmount: 4,
    });

    // Abiye 2 adet altını portföyden öder (bankadan tekrar düşülmemeli)
    store.getState().addDebtPayment(debt.id, {
      quantity: 2,
      unitPriceMinor: 950_000,
      occurredOn: today,
      paymentSource: 'portfolio',
      note: 'Portföyden teslim',
    });

    const stateAfterPay = store.getState();
    const qHold = computeHoldings(stateAfterPay.lots).find((h) => h.assetKey === 'quarterGold');
    expect(qHold?.quantity ?? 0).toBe(0); // 2 alım - 2 teslim = 0 adet (kapanmış)
    expect(stateAfterPay.lots).toHaveLength(2);

    const bal = accountBalances(
      stateAfterPay.accounts,
      stateAfterPay.transactions,
      stateAfterPay.lots,
      stateAfterPay.debts,
    );
    // 50.000 TL maaş - 18.000 TL altın alımı = 32.000 TL (portföy borç ödemesi tekrar düşmez)
    expect(bal.acc_bank).toBe(5_000_000 - 1_800_000);

    const outflow = monthlyOutflowBreakdown(
      stateAfterPay.transactions,
      stateAfterPay.debts,
      stateAfterPay.lots,
      month,
    );
    expect(outflow.assetBuyMinor).toBe(1_800_000);
    expect(outflow.debtPaidPortfolioMinor).toBe(1_900_000);
    expect(outflow.totalCashOutMinor).toBe(1_800_000);

    // Ödemeyi güncellersek bağlı lot da güncellenir
    const paymentId = stateAfterPay.debts[0]!.payments[0]!.id;
    store.getState().updateDebtPayment(debt.id, paymentId, { quantity: 1 });
    expect(computeHoldings(store.getState().lots).find((h) => h.assetKey === 'quarterGold')?.quantity).toBe(1);

    // Ödemeyi silersek bağlı lot da temizlenir
    store.getState().deleteDebtPayment(debt.id, paymentId);
    expect(store.getState().lots).toHaveLength(1);
    expect(computeHoldings(store.getState().lots).find((h) => h.assetKey === 'quarterGold')?.quantity).toBe(2);
  });

  it('lot, borç, hedef düzenleme ve Film/Dizi listesi CRUD + bulut birleştirme çalışır', () => {
    const store = createAurumStore(memoryStorage());
    const today = todayISO();

    const lot = store.getState().addLot({
      assetKey: 'usd',
      side: 'buy',
      quantity: 100,
      unitPriceMinor: 3_400,
      occurredOn: today,
    });
    store.getState().updateLot(lot.id, { quantity: 150, note: 'Güncellendi' });
    expect(store.getState().lots[0]!.quantity).toBe(150);

    const debt = store.getState().addDebt({
      direction: 'owed',
      personName: 'Ali',
      unit: 'TRY',
      totalAmount: 100_000,
    });
    store.getState().updateDebt(debt.id, { totalAmount: 250_000 });
    expect(store.getState().debts[0]!.totalAmount).toBe(250_000);

    const goal = store.getState().addGoal({
      title: 'Tatil',
      icon: 'Plane',
      targetMinor: 1_000_000,
      savedMinor: 200_000,
    });
    store.getState().updateGoal(goal.id, { targetMinor: 1_500_000 });
    expect(store.getState().goals[0]!.targetMinor).toBe(1_500_000);

    store.getState().addCustomSubcategory('market', 'Atıştırmalık');
    const watch = store.getState().addWatchItem({
      title: 'Severance',
      mediaType: 'series',
      status: 'watching',
      rating: 5,
      year: '2022',
    });
    store.getState().updateWatchItem(watch.id, { status: 'watched' });
    expect(store.getState().watchlist[0]!.status).toBe('watched');

    const localData = extractAurumData(store.getState());
    const emptyCloud: CloudSnapshot = {
      hasData: true,
      customSubcategories: { bill: ['Aidat'] },
      accounts: [],
      transactions: [],
      lots: [],
      recurring: [],
      goals: [],
      goalContributions: [],
      notes: [],
      debts: [],
      documents: [],
      watchlist: [],
    };
    const merged = mergeCloudAndLocalData(localData, emptyCloud);
    expect(merged.watchlist).toHaveLength(1);
    expect(merged.profile.customSubcategories?.market).toContain('Atıştırmalık');
    expect(merged.profile.customSubcategories?.bill).toContain('Aidat');

    store.getState().deleteWatchItem(watch.id);
    expect(store.getState().watchlist).toHaveLength(0);
  });

  it('bankadan altın alışı ve nakit borç ödemesini aylık gelir-gidere ve kategori kırılımına işler', () => {
    const month = todayISO().slice(0, 7);
    const cf = monthlyCashflow(
      [
        {
          id: 't1',
          kind: 'income',
          amountMinor: 3_000_000,
          accountId: 'acc_bank',
          categoryId: 'salary',
          occurredOn: `${month}-01`,
          status: 'done',
          createdAt: '2026-12-01T09:00:00Z',
        },
        {
          id: 't2',
          kind: 'expense',
          amountMinor: 500_000,
          accountId: 'acc_bank',
          categoryId: 'rent',
          occurredOn: `${month}-02`,
          status: 'done',
          createdAt: '2026-12-02T09:00:00Z',
        },
      ],
      month,
      [
        {
          id: 'l1',
          assetKey: 'quarterGold',
          side: 'buy',
          quantity: 2,
          unitPriceMinor: 842_000,
          occurredOn: `${month}-05`,
          fundingAccountId: 'acc_bank',
          createdAt: '2026-12-05T09:00:00Z',
        },
      ],
      [
        {
          id: 'd1',
          direction: 'owe',
          personName: 'Abim',
          unit: 'quarterGold',
          totalAmount: 4,
          payments: [
            {
              id: 'p_port',
              quantity: 1,
              unitPriceMinor: 842_000,
              totalPaidMinor: 842_000,
              occurredOn: `${month}-06`,
              paymentSource: 'portfolio',
              createdAt: '2026-12-06T09:00:00Z',
            },
            {
              id: 'p_cash',
              quantity: 1,
              unitPriceMinor: 850_000,
              totalPaidMinor: 850_000,
              occurredOn: `${month}-07`,
              paymentSource: 'account',
              fundingAccountId: 'acc_bank',
              createdAt: '2026-12-07T09:00:00Z',
            },
          ],
          createdAt: '2026-12-01T09:00:00Z',
        },
      ],
    );
    // Gider: 500.000 kira + 1.684.000 altın alışı + 850.000 hesaptan borç ödemesi (portföyden ödeme çift sayılmaz)
    expect(cf.incomeMinor).toBe(3_000_000);
    expect(cf.expenseMinor).toBe(500_000 + 1_684_000 + 850_000);

    const cats = categoryBreakdown(
      [],
      DEFAULT_CATEGORIES,
      month,
      'expense',
      [
        {
          id: 'l1',
          assetKey: 'quarterGold',
          side: 'buy',
          quantity: 2,
          unitPriceMinor: 842_000,
          occurredOn: `${month}-05`,
          fundingAccountId: 'acc_bank',
          createdAt: '2026-12-05T09:00:00Z',
        },
      ],
      [],
    );
    expect(cats[0]?.categoryId).toBe('gold_fx');
    expect(cats[0]?.amountMinor).toBe(1_684_000);

    const sub = subcategoryBreakdown(
      [],
      month,
      'gold_fx',
      [
        {
          id: 'l1',
          assetKey: 'quarterGold',
          side: 'buy',
          quantity: 2,
          unitPriceMinor: 842_000,
          occurredOn: `${month}-05`,
          fundingAccountId: 'acc_bank',
          createdAt: '2026-12-05T09:00:00Z',
        },
      ],
      [],
    );
    expect(sub[0]?.label).toBe('Çeyrek Altın');
    expect(sub[0]?.amountMinor).toBe(1_684_000);
  });

  it('QR URI ve manuel 8 haneli eşleştirme kodunu doğru ayrıştırır', () => {
    expect(parseQrPayload('aurum://qr-login?id=550e8400-e29b-41d4-a716-446655440000&code=ab12-cd34')).toEqual({
      id: '550e8400-e29b-41d4-a716-446655440000',
      code: 'AB12CD34',
    });
    expect(parseQrPayload('  wxyz-9876 ')).toEqual({ code: 'WXYZ9876' });
    expect(parseQrPayload('geçersiz')).toBeNull();
  });

  it('sha256Hex Web Crypto ile birebir aynı SHA-256 özeti üretir', () => {
    expect(sha256Hex('123456')).toBe('8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92');
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });

  it('Account.cardColor ve Profile.vaultPinHash cloudSync ile korunur ve fingerprinti günceller', () => {
    const store = createAurumStore(memoryStorage());
    const baseData = extractAurumData(store.getState());
    const fpBefore = computeSyncFingerprint(baseData);

    const pinDigest = sha256Hex('246810');
    store.getState().setVaultPinHash(pinDigest);
    store.getState().updateAccount('acc_bank', {
      cardColor: '#1E7A56',
      bankName: 'Garanti BBVA',
      holderName: 'Melih Koçan',
      last4: '0806',
      expiry: '08/29',
      iban: 'TR640006200041200006290806',
    });

    const modified = extractAurumData(store.getState());
    expect(computeSyncFingerprint(modified)).not.toBe(fpBefore);

    const cloudSnap = mapRemoteRowsToCloudSnapshot({
      profiles: [{ id: 'u1', display_name: 'Melih' }],
      user_preferences: [{ user_id: 'u1', theme: 'dark', hide_balances: false, vault_pin_hash: pinDigest }],
      accounts: [
        {
          id: 'uuid_acc_bank',
          client_id: 'acc_bank',
          name: 'Garanti BBVA',
          kind: 'bank',
          currency: 'TRY',
          opening_balance_minor: 500_000,
          card_color: '#1E7A56',
          bank_name: 'Garanti BBVA',
          holder_name: 'Melih Koçan',
          last4: '0806',
          expiry: '08/29',
          iban: 'TR640006200041200006290806',
          created_at: '2026-12-09T10:00:00Z',
        },
      ],
      recurring_transactions: [],
      transactions: [],
      asset_lots: [],
      debts: [],
      debt_payments: [],
      goals: [],
      goal_contributions: [],
      notes: [],
      documents: [],
      transaction_attachments: [],
      watchlist_items: [],
    });

    expect(cloudSnap.vaultPinHash).toBe(pinDigest);
    expect(cloudSnap.accounts[0]?.cardColor).toBe('#1E7A56');
    expect(cloudSnap.accounts[0]?.bankName).toBe('Garanti BBVA');
    expect(cloudSnap.accounts[0]?.last4).toBe('0806');

    const applied = applyCloudSnapshotToLocal(baseData, cloudSnap);
    expect(applied.profile.vaultPinHash).toBe(pinDigest);
    expect(applied.accounts[0]?.cardColor).toBe('#1E7A56');
    expect(applied.accounts[0]?.holderName).toBe('Melih Koçan');
    expect(applied.accounts[0]?.expiry).toBe('08/29');
    expect(applied.accounts[0]?.iban).toBe('TR640006200041200006290806');
  });

  it('fiyat alarmları alt/üst hedefi doğru değerlendirir ve tetiklenmiş/pasif olanları atlar', () => {
    const hits = evaluateTriggeredPriceAlerts(
      [
        {
          id: 'al_below_hit',
          assetKey: 'quarterGold',
          direction: 'below',
          targetPriceMinor: 1_000_000,
          active: true,
          createdAt: '2026-12-09T10:00:00Z',
        },
        {
          id: 'al_above_hit',
          assetKey: 'usd',
          direction: 'above',
          targetPriceMinor: 3_500,
          active: true,
          note: 'Dolar hedefi',
          createdAt: '2026-12-09T10:00:00Z',
        },
        {
          id: 'al_already_triggered',
          assetKey: 'quarterGold',
          direction: 'below',
          targetPriceMinor: 1_000_000,
          active: true,
          triggeredAt: '2026-12-09T11:00:00Z',
          createdAt: '2026-12-09T10:00:00Z',
        },
        {
          id: 'al_inactive',
          assetKey: 'usd',
          direction: 'above',
          targetPriceMinor: 1_000,
          active: false,
          createdAt: '2026-12-09T10:00:00Z',
        },
      ],
      { quarterGold: 985_000, usd: 3_620 },
    );

    expect(hits).toHaveLength(2);
    expect(hits.map((h) => h.alert.id)).toEqual(['al_below_hit', 'al_above_hit']);
    expect(hits[0]?.title).toContain('Çeyrek Altın');
    expect(hits[1]?.body).toContain('Dolar hedefi');
  });

  it('bildirim tekilleştirici aynı başlık/içeriği pencere içinde bastırır, süre bitince tekrar izin verir', () => {
    const deduper = createNotificationDeduper(15_000);
    const key1 = notificationContentKey('Yeni Web Oturumu Açıldı', 'Chrome · Windows ile oturum başlatıldı.');
    const key2 = notificationContentKey('  yeni web oturumu açıldı ', 'chrome · windows   ile oturum başlatıldı.');
    const keyOther = notificationContentKey('Fiyat Alarmı', 'Çeyrek altın hedefe ulaştı.');

    expect(deduper.shouldSuppress(key1, 1_000)).toBe(false);
    expect(deduper.shouldSuppress(key2, 2_500)).toBe(true);
    expect(deduper.shouldSuppress(keyOther, 3_000)).toBe(false);
    expect(deduper.shouldSuppress(key1, 16_001)).toBe(false);
  });
});
