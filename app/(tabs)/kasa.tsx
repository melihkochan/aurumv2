import { useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarClock, ChevronDown, ChevronRight, ChevronUp, Lock, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AccountCard } from '@/components/AccountCard';
import { BankCardSleeve } from '@/components/BankCardSleeve';
import { Divider, TxRow } from '@/components/TxRow';
import { AText } from '@/components/ui/AText';
import { Chip, ChipRow, Segmented } from '@/components/ui/Controls';
import { LiveDot } from '@/components/ui/LiveDot';
import { Money } from '@/components/ui/Money';
import { HeaderActionPill, MainSectionHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { PinLockGate } from '@/components/ui/PinLockGate';
import { EmptyCard, GoldButton, ProgressBar, SecondaryButton } from '@/components/ui/Parts';
import { Screen, SectionTitle } from '@/components/ui/Screen';
import { TintIcon } from '@/components/ui/TintIcon';
import { addDaysISO, dayLabelTR, formatDateTR } from '@/domain/dates';
import { lotTotalMinor, summarizeDebt } from '@/domain/engine';
import { ASSETS, ASSET_ORDER } from '@/domain/market';
import { formatMoney, formatPercent, formatQuantity } from '@/domain/money';
import type { AssetKey } from '@/domain/types';
import { tap } from '@/lib/haptics';
import { useMarketSync } from '@/lib/marketClient';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useDerived } from '@/store/useDerived';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

type Tab = 'accounts' | 'assets' | 'debts';

export default function KasaScreen() {
  const c = useColors();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const kasaTabIntent = useUi((s) => s.kasaTabIntent);
  const setKasaTabIntent = useUi((s) => s.setKasaTabIntent);
  const [tab, setTab] = useState<Tab>(
    kasaTabIntent ?? (params.tab === 'assets' || params.tab === 'debts' ? params.tab : 'accounts'),
  );
  useEffect(() => {
    if (kasaTabIntent) {
      setTab(kasaTabIntent);
      setKasaTabIntent(null);
      return;
    }
    if (params.tab === 'accounts' || params.tab === 'assets' || params.tab === 'debts') {
      setTab(params.tab);
    }
  }, [kasaTabIntent, params.tab, setKasaTabIntent]);

  const accounts = useAurum((s) => s.accounts);
  const transactions = useAurum((s) => s.transactions);
  const categories = useAurum((s) => s.categories);
  const lots = useAurum((s) => s.lots);
  const debts = useAurum((s) => s.debts);
  const documents = useAurum((s) => s.documents);
  const prices = useAurum((s) => s.prices);
  const priceSource = useAurum((s) => s.priceSource ?? 'sample');
  const pricesUpdatedAt = useAurum((s) => s.pricesUpdatedAt);
  const priceChanges = useAurum((s) => s.priceChanges ?? {});
  const marketLoading = useMarketSync((s) => s.loading);
  const marketError = useMarketSync((s) => s.error);
  const refreshMarket = useMarketSync((s) => s.refresh);
  const hidden = useAurum((s) => s.profile.hideBalances);
  const profileName = useAurum((s) => s.profile.name);
  const kasaLockEnabled = useAurum((s) => Boolean(s.profile.kasaLockEnabled));
  const [kasaUnlocked, setKasaUnlocked] = useState(false);
  const openAdd = useUi((s) => s.openAdd);
  const openEditLot = useUi((s) => s.openEditLot);
  const openAccount = useUi((s) => s.openAccount);
  const openDebt = useUi((s) => s.openDebt);
  const openDebtPayment = useUi((s) => s.openDebtPayment);
  const openTxDetail = useUi((s) => s.openTxDetail);
  const d = useDerived();

  const [openLot, setOpenLot] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [showClosedHoldings, setShowClosedHoldings] = useState(false);
  const [lotAssetFilter, setLotAssetFilter] = useState<'all' | AssetKey>('all');
  const [showAllLots, setShowAllLots] = useState(false);
  const [openDebtId, setOpenDebtId] = useState<string | null>(null);
  const [accFilter, setAccFilter] = useState<string>('all');

  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archived), [accounts]);
  const archivedAccounts = useMemo(() => accounts.filter((a) => a.archived), [accounts]);

  const { bankTotal, cashTotal, cardTotal } = useMemo(() => {
    let bank = 0;
    let cash = 0;
    let card = 0;
    for (const a of accounts) {
      const bal = d.balances[a.id] ?? 0;
      const minor =
        a.currency === 'TRY'
          ? bal
          : Math.round((bal / 100) * (prices[a.currency === 'USD' ? 'usd' : 'eur'] ?? 0));
      if (a.kind === 'bank') bank += minor;
      else if (a.kind === 'cash') cash += minor;
      else card += minor;
    }
    return { bankTotal: bank, cashTotal: cash, cardTotal: card };
  }, [accounts, d.balances, prices]);

  const recentAccountTxs = useMemo(() => {
    return [...transactions]
      .filter((t) => accFilter === 'all' || t.accountId === accFilter || t.toAccountId === accFilter)
      .sort((a, b) =>
        a.occurredOn === b.occurredOn
          ? b.createdAt.localeCompare(a.createdAt)
          : b.occurredOn.localeCompare(a.occurredOn),
      )
      .slice(0, 6);
  }, [transactions, accFilter]);

  const docCountByTx = useMemo(() => {
    const map = new Map<string, number>();
    for (const doc of documents) {
      if (doc.transactionId) map.set(doc.transactionId, (map.get(doc.transactionId) ?? 0) + 1);
    }
    return map;
  }, [documents]);

  const lotCountByAsset = useMemo(() => {
    const map = new Map<AssetKey, number>();
    for (const l of lots) {
      map.set(l.assetKey, (map.get(l.assetKey) ?? 0) + 1);
    }
    return map;
  }, [lots]);

  const holdings = d.valued.filter((h) => h.quantity > 0);
  const closedHoldings = d.valued.filter((h) => h.quantity <= 0 && (lotCountByAsset.get(h.assetKey) ?? 0) > 0);
  const totalCost = holdings.reduce((s, h) => s + h.costBasisMinor, 0);
  const totalValue = holdings.reduce((s, h) => s + h.marketValueMinor, 0);
  const totalPnl = totalValue - totalCost;
  const realized = d.valued.reduce((s, h) => s + h.realizedPnlMinor, 0);

  const sortedLots = useMemo(
    () =>
      [...lots].sort((a, b) =>
        b.occurredOn === a.occurredOn
          ? b.createdAt.localeCompare(a.createdAt)
          : b.occurredOn.localeCompare(a.occurredOn),
      ),
    [lots],
  );

  const lotFilterAssets = useMemo(
    () => ASSET_ORDER.filter((k) => (lotCountByAsset.get(k) ?? 0) > 0),
    [lotCountByAsset],
  );

  const filteredSortedLots = useMemo(
    () => (lotAssetFilter === 'all' ? sortedLots : sortedLots.filter((l) => l.assetKey === lotAssetFilter)),
    [sortedLots, lotAssetFilter],
  );

  const visibleLots = useMemo(
    () => (showAllLots ? filteredSortedLots : filteredSortedLots.slice(0, 10)),
    [filteredSortedLots, showAllLots],
  );

  const headerSubtitle =
    tab === 'accounts'
      ? 'Hesaplarını ve nakit akışını yönet'
      : tab === 'assets'
        ? 'Altın, döviz portföyü ve canlı kurlar'
        : 'Verilen ve alınan borç takibi';

  const headerAction =
    tab === 'accounts' ? (
      <HeaderActionPill
        label="Hesap"
        icon={<Plus size={14} color={c.gold} strokeWidth={2.2} />}
        onPress={() => openAccount()}
        accessibilityLabel="Yeni hesap ekle"
      />
    ) : tab === 'assets' ? (
      <HeaderActionPill
        label="Alış / Satış"
        icon={<Plus size={14} color={c.gold} strokeWidth={2.2} />}
        onPress={() => openAdd('asset')}
        accessibilityLabel="Altın veya döviz ekle"
      />
    ) : (
      <HeaderActionPill
        label="Borç"
        icon={<Plus size={14} color={c.gold} strokeWidth={2.2} />}
        onPress={openDebt}
        accessibilityLabel="Yeni borç veya alacak ekle"
      />
    );

  if (kasaLockEnabled && !kasaUnlocked) {
    return (
      <Screen
        header={<MainSectionHeader title="Varlıklarım" subtitle="Kasa kilidi aktif · PIN veya Face ID ile aç" />}
      >
        <PinLockGate
          mode="unlock"
          title="Kasa Kilitli"
          subtitle="Hesaplarını, kartlarını, portföyünü ve borçlarını görmek için 6 haneli PIN kodunu gir veya Face ID kullan."
          onUnlocked={() => setKasaUnlocked(true)}
        />
      </Screen>
    );
  }

  return (
    <Screen
      header={
        <MainSectionHeader
          title="Varlıklarım"
          subtitle={headerSubtitle}
          right={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {kasaLockEnabled ? (
                <Pressable
                  onPress={() => {
                    tap();
                    setKasaUnlocked(false);
                  }}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: c.surface2,
                    borderWidth: 1,
                    borderColor: c.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                  accessibilityLabel="Kasayı kilitle"
                >
                  <Lock size={14} color={c.gold} />
                </Pressable>
              ) : null}
              {headerAction}
            </View>
          }
        />
      }
    >
      <Segmented
        options={[
          { key: 'accounts', label: 'Hesaplar' },
          { key: 'assets', label: 'Altın & Döviz' },
          { key: 'debts', label: `Borçlar${debts.length ? ` (${debts.length})` : ''}` },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'accounts' ? (
        <>
          <Panel padding={SPACING.base} gap={SPACING.md}>
            <View style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <AText weight="medium" muted style={{ fontSize: 12 }}>
                  Toplam nakit (TL karşılığı)
                </AText>
                <View
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                    borderRadius: RADIUS.pill,
                    backgroundColor: c.surface2,
                    borderWidth: 1,
                    borderColor: c.border,
                  }}
                >
                  <AText weight="medium" muted tabular style={{ fontSize: 11 }}>
                    {activeAccounts.length} hesap
                  </AText>
                </View>
              </View>
              <Money minor={d.nw.liquidMinor} size={34} weight="bold" />
            </View>
            <View style={{ height: 1, backgroundColor: c.border }} />
            <View style={{ flexDirection: 'row' }}>
              <View style={{ flex: 1, gap: 3, paddingRight: SPACING.sm }}>
                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                  Banka
                </AText>
                <Money minor={bankTotal} size={14} weight="semibold" decimals={false} />
              </View>
              <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
              <View style={{ flex: 1, gap: 3, paddingHorizontal: SPACING.md }}>
                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                  Nakit
                </AText>
                <Money minor={cashTotal} size={14} weight="semibold" decimals={false} />
              </View>
              <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
              <View style={{ flex: 1, gap: 3, paddingLeft: SPACING.md }}>
                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                  Kredi Kartı
                </AText>
                <Money minor={cardTotal} size={14} weight="semibold" tone={cardTotal < 0 ? 'neg' : 'default'} decimals={false} />
              </View>
            </View>
          </Panel>

          <View style={{ gap: SPACING.sm }}>
            <SectionTitle title="Hesaplarım" />

            {activeAccounts.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 14, paddingRight: 16 }}
              >
                {activeAccounts.map((acc) => (
                  <BankCardSleeve
                    key={`sleeve-${acc.id}`}
                    account={acc}
                    balanceMinor={d.balances[acc.id] ?? 0}
                    globalHidden={hidden}
                    profileName={profileName}
                    onOpenDetail={() => router.push({ pathname: '/hesap/[id]', params: { id: acc.id } })}
                    onEdit={() => openAccount(acc.id)}
                  />
                ))}
              </ScrollView>
            ) : null}

          {activeAccounts.length === 0 ? (
            <EmptyCard title="Aktif hesap yok" text="Banka hesabı, nakit cüzdan veya kredi kartı ekleyerek başla.">
              <GoldButton label="Hesap ekle" onPress={() => openAccount()} />
            </EmptyCard>
          ) : (
            <Panel padding={4}>
              {activeAccounts.map((a, i) => {
                const accTxs = transactions
                  .filter((t) => t.accountId === a.id || t.toAccountId === a.id)
                  .sort((x, y) => y.occurredOn.localeCompare(x.occurredOn));
                return (
                  <View key={a.id} style={{ paddingHorizontal: SPACING.md }}>
                    {i > 0 ? <Divider /> : null}
                    <AccountCard
                      account={a}
                      balanceMinor={d.balances[a.id] ?? 0}
                      txCount={accTxs.length}
                      today={d.today}
                      onPress={() => router.push({ pathname: '/hesap/[id]', params: { id: a.id } })}
                    />
                  </View>
                );
              })}
            </Panel>
          )}

          {archivedAccounts.length > 0 ? (
            <View style={{ gap: SPACING.sm, marginTop: 4 }}>
              <Pressable
                onPress={() => setShowArchived((v) => !v)}
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 }}
              >
                <AText weight="semibold" muted style={{ fontSize: 12.5 }}>
                  Arşivlenen hesaplar ({archivedAccounts.length})
                </AText>
                {showArchived ? <ChevronUp size={14} color={c.muted} /> : <ChevronDown size={14} color={c.muted} />}
              </Pressable>
              {showArchived ? (
                <Panel padding={4} style={{ opacity: 0.86 }}>
                  {archivedAccounts.map((a, i) => {
                    const accTxs = transactions.filter((t) => t.accountId === a.id || t.toAccountId === a.id);
                    return (
                      <View key={a.id} style={{ paddingHorizontal: SPACING.md }}>
                        {i > 0 ? <Divider /> : null}
                        <AccountCard
                          account={a}
                          balanceMinor={d.balances[a.id] ?? 0}
                          txCount={accTxs.length}
                          today={d.today}
                          onPress={() => router.push({ pathname: '/hesap/[id]', params: { id: a.id } })}
                        />
                      </View>
                    );
                  })}
                </Panel>
              ) : null}
            </View>
          ) : null}
          </View>

          {transactions.length > 0 ? (
            <View style={{ gap: SPACING.sm }}>
              <SectionTitle
                title="Hesap hareketleri"
                right={
                  <Pressable onPress={() => router.push('/islemler')} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                    <AText weight="semibold" style={{ fontSize: 12.5, color: c.gold }}>
                      Tümünü gör
                    </AText>
                    <ChevronRight size={14} color={c.gold} />
                  </Pressable>
                }
              />
              <ChipRow scroll>
                <Chip label="Tümü" active={accFilter === 'all'} onPress={() => setAccFilter('all')} />
                {accounts.map((a) => (
                  <Chip key={a.id} label={a.name} active={accFilter === a.id} onPress={() => setAccFilter(a.id)} />
                ))}
              </ChipRow>
              <Panel padding={4}>
                {recentAccountTxs.map((t, i) => (
                  <View key={t.id} style={{ paddingHorizontal: SPACING.md }}>
                    {i > 0 ? <Divider /> : null}
                    <Pressable onPress={() => openTxDetail(t.id)} style={({ pressed }) => ({ opacity: pressed ? 0.72 : 1 })}>
                      <TxRow
                        tx={t}
                        categories={categories}
                        accounts={accounts}
                        today={d.today}
                        showDay
                        attachmentCount={docCountByTx.get(t.id) ?? 0}
                      />
                    </Pressable>
                  </View>
                ))}
              </Panel>
            </View>
          ) : null}
        </>
      ) : null}

      {tab === 'assets' ? (
        <>
          <Panel padding={SPACING.base} gap={SPACING.base}>
            <View style={{ gap: 4 }}>
              <AText weight="medium" muted style={{ fontSize: 12 }}>
                Güncel portföy değeri
              </AText>
              <Money minor={totalValue} size={32} weight="bold" />
            </View>
            <View style={{ height: 1, backgroundColor: c.border }} />
            <View style={{ flexDirection: 'row' }}>
              <View style={{ flex: 1, gap: 3, paddingRight: SPACING.sm }}>
                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                  Maliyet
                </AText>
                <Money minor={totalCost} size={14} weight="semibold" decimals={false} />
              </View>
              <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
              <View style={{ flex: 1, gap: 3, paddingHorizontal: SPACING.md }}>
                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                  Kâr / Zarar
                </AText>
                <Money minor={totalPnl} size={14} weight="semibold" tone="auto" signed decimals={false} />
              </View>
              <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
              <View style={{ flex: 1, gap: 3, paddingLeft: SPACING.md }}>
                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                  Gerçekleşen
                </AText>
                <Money minor={realized} size={14} weight="semibold" tone="auto" signed decimals={false} />
              </View>
            </View>
          </Panel>

          {/* Canlı Piyasa Özeti */}
          <Panel elevated padding={12} gap={10}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <LiveDot active={priceSource === 'live'} size={7} />
                <AText
                  weight="semibold"
                  style={{ fontSize: 12.5, color: priceSource === 'live' ? c.text : c.gold }}
                  numberOfLines={1}
                >
                  {priceSource === 'live' ? 'Canlı Piyasa' : 'Referans Fiyatlar'}
                </AText>
              </View>
              <Pressable
                onPress={() => void refreshMarket(true)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: RADIUS.pill,
                  backgroundColor: c.goldSoft,
                  borderWidth: 1,
                  borderColor: c.goldBorder,
                  opacity: pressed ? 0.72 : 1,
                })}
              >
                <RefreshCw size={11} color={c.gold} strokeWidth={2.1} />
                <AText weight="semibold" style={{ fontSize: 11, color: c.gold }}>
                  {marketLoading ? 'Çekiliyor...' : priceSource === 'live' ? 'Yenile' : 'Canlı Kuru Çek'}
                </AText>
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {ASSET_ORDER.map((k) => {
                const chg = priceChanges[k];
                const hasChg = typeof chg === 'number' && Number.isFinite(chg) && chg !== 0;
                return (
                  <Pressable
                    key={k}
                    onPress={() => router.push({ pathname: '/piyasa', params: { asset: k } })}
                    style={({ pressed }) => ({
                      width: '31%',
                      flexGrow: 1,
                      gap: 2,
                      paddingVertical: 6,
                      paddingHorizontal: 8,
                      borderRadius: RADIUS.sm,
                      backgroundColor: c.surface,
                      borderWidth: 1,
                      borderColor: c.border,
                      opacity: pressed ? 0.78 : 1,
                    })}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <AText weight="medium" muted style={{ fontSize: 10.5 }}>
                        {ASSETS[k].short}
                      </AText>
                      {hasChg ? (
                        <AText
                          weight="semibold"
                          tabular
                          style={{ fontSize: 10, color: chg > 0 ? c.pos : c.neg }}
                        >
                          {`${chg > 0 ? '+' : ''}${chg.toFixed(1).replace('.', ',')}%`}
                        </AText>
                      ) : null}
                    </View>
                    <AText weight="semibold" tabular style={{ fontSize: 12 }}>
                      {formatMoney(prices[k] ?? 0, { decimals: k === 'usd' || k === 'eur' })}
                    </AText>
                  </Pressable>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <AText weight="medium" muted style={{ fontSize: 11, flex: 1 }}>
                {marketError
                  ? marketError
                  : priceSource === 'live' && pricesUpdatedAt
                    ? `Son güncelleme: ${new Date(pricesUpdatedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`
                    : 'Varsayılan kur aktif · Yenile ile canlı fiyat çekilir'}
              </AText>
              <Pressable
                onPress={() => router.push('/piyasa')}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 2,
                  opacity: pressed ? 0.72 : 1,
                })}
              >
                <AText weight="semibold" style={{ fontSize: 11.5, color: c.gold }}>
                  Grafikler
                </AText>
                <ChevronRight size={13} color={c.gold} />
              </Pressable>
            </View>
          </Panel>

          {holdings.length === 0 ? (
            <EmptyCard title="Henüz altın ya da döviz yok" text="Çeyrek, gram altın veya dolar alışını gir; kâr/zararını canlı takip et.">
              <GoldButton label="Alış / satış ekle" icon={<Plus size={17} color={c.onGold} />} onPress={() => openAdd('asset')} />
            </EmptyCard>
          ) : (
            <Panel padding={4}>
              {holdings.map((h, i) => {
                const meta = ASSETS[h.assetKey];
                const isFx = meta.group === 'currency';
                const lotCount = lotCountByAsset.get(h.assetKey) ?? 0;
                return (
                  <View key={h.assetKey} style={{ paddingHorizontal: SPACING.md }}>
                    {i > 0 ? <Divider /> : null}
                    <Pressable
                      onPress={() => {
                        tap();
                        router.push({ pathname: '/varlik/[key]', params: { key: h.assetKey } });
                      }}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: SPACING.md,
                        paddingVertical: 13,
                        opacity: pressed ? 0.76 : 1,
                      })}
                    >
                      <TintIcon name={meta.group === 'gold' ? 'Coins' : 'Banknote'} color={meta.group === 'gold' ? c.gold : c.pos} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <AText weight="semibold" style={{ fontSize: 14.5 }}>
                          {meta.name}
                        </AText>
                        <AText weight="medium" muted style={{ fontSize: 12 }}>
                          {formatQuantity(h.quantity)} {meta.unit}
                          {lotCount > 0 ? ` · ${lotCount} kayıt` : ''} · ort. {formatMoney(h.avgCostMinor, { decimals: isFx, hidden })}
                        </AText>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 2 }}>
                        <Money minor={h.marketValueMinor} weight="bold" size={14.5} decimals={false} />
                        <AText weight="semibold" style={{ fontSize: 12, color: h.unrealizedPnlMinor >= 0 ? c.pos : c.neg }}>
                          {formatPercent(h.pnlPercent)}
                        </AText>
                      </View>
                      <ChevronRight size={15} color={c.muted} />
                    </Pressable>
                  </View>
                );
              })}
            </Panel>
          )}

          {closedHoldings.length > 0 ? (
            <View style={{ gap: SPACING.sm }}>
              <Pressable
                onPress={() => setShowClosedHoldings((v) => !v)}
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 }}
              >
                <AText weight="semibold" muted style={{ fontSize: 12.5 }}>
                  Kapanan pozisyonlar ({closedHoldings.length})
                </AText>
                {showClosedHoldings ? <ChevronUp size={14} color={c.muted} /> : <ChevronDown size={14} color={c.muted} />}
              </Pressable>
              {showClosedHoldings ? (
                <Panel padding={4} style={{ opacity: 0.9 }}>
                  {closedHoldings.map((h, i) => {
                    const meta = ASSETS[h.assetKey];
                    const lotCount = lotCountByAsset.get(h.assetKey) ?? 0;
                    return (
                      <View key={h.assetKey} style={{ paddingHorizontal: SPACING.md }}>
                        {i > 0 ? <Divider /> : null}
                        <Pressable
                          onPress={() => {
                            tap();
                            router.push({ pathname: '/varlik/[key]', params: { key: h.assetKey } });
                          }}
                          style={({ pressed }) => ({
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: SPACING.md,
                            paddingVertical: 12,
                            opacity: pressed ? 0.76 : 1,
                          })}
                        >
                          <TintIcon name={meta.group === 'gold' ? 'Coins' : 'Banknote'} color={c.muted} />
                          <View style={{ flex: 1, gap: 2 }}>
                            <AText weight="semibold" style={{ fontSize: 14 }}>
                              {meta.name}
                            </AText>
                            <AText weight="medium" muted style={{ fontSize: 12 }}>
                              {lotCount} geçmiş işlem
                            </AText>
                          </View>
                          <View style={{ alignItems: 'flex-end', gap: 2 }}>
                            <Money
                              minor={h.realizedPnlMinor}
                              weight="semibold"
                              size={13.5}
                              tone="auto"
                              signed
                              decimals={false}
                            />
                            <AText weight="medium" muted style={{ fontSize: 11 }}>
                              Gerçekleşen K/Z
                            </AText>
                          </View>
                          <ChevronRight size={15} color={c.muted} />
                        </Pressable>
                      </View>
                    );
                  })}
                </Panel>
              ) : null}
            </View>
          ) : null}

          {lots.length > 0 ? (
            <View style={{ gap: SPACING.sm }}>
              <SectionTitle title={`İşlem geçmişi (${filteredSortedLots.length})`} />
              {lotFilterAssets.length > 1 ? (
                <ChipRow scroll>
                  <Chip
                    label={`Tümü (${sortedLots.length})`}
                    active={lotAssetFilter === 'all'}
                    onPress={() => {
                      setLotAssetFilter('all');
                      setShowAllLots(false);
                    }}
                  />
                  {lotFilterAssets.map((k) => (
                    <Chip
                      key={k}
                      label={`${ASSETS[k].short} (${lotCountByAsset.get(k) ?? 0})`}
                      active={lotAssetFilter === k}
                      onPress={() => {
                        setLotAssetFilter(k);
                        setShowAllLots(false);
                      }}
                    />
                  ))}
                </ChipRow>
              ) : null}
              <Panel padding={4}>
                {visibleLots.map((l, i) => {
                  const meta = ASSETS[l.assetKey];
                  const isFx = meta.group === 'currency';
                  return (
                    <View key={l.id} style={{ paddingHorizontal: SPACING.md }}>
                      {i > 0 ? <Divider inset={0} /> : null}
                      <Pressable
                        onPress={() => setOpenLot(openLot === l.id ? null : l.id)}
                        style={({ pressed }) => ({ opacity: pressed ? 0.78 : 1 })}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.md, paddingVertical: 12 }}>
                          <View style={{ flex: 1, gap: 2 }}>
                            <AText weight="semibold" style={{ fontSize: 14 }}>
                              {l.side === 'buy' ? 'Alış' : 'Satış'} · {meta.short}
                            </AText>
                            <AText weight="medium" muted style={{ fontSize: 12 }}>
                              {formatQuantity(l.quantity)} {meta.unit} × {formatMoney(l.unitPriceMinor, { decimals: isFx, hidden })} · {formatDateTR(l.occurredOn)}
                            </AText>
                            {l.note ? (
                              <AText weight="medium" muted style={{ fontSize: 11.5 }} numberOfLines={1}>
                                {l.note}
                              </AText>
                            ) : null}
                          </View>
                          <Money
                            minor={l.side === 'sell' ? lotTotalMinor(l) : -lotTotalMinor(l)}
                            tone="auto"
                            signed
                            weight="bold"
                            size={14}
                            decimals={false}
                          />
                        </View>
                      </Pressable>
                      {openLot === l.id ? (
                        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                          <View style={{ flex: 1 }}>
                            <SecondaryButton
                              label="Düzenle"
                              small
                              icon={<Pencil size={13} color={c.text} />}
                              onPress={() => {
                                setOpenLot(null);
                                openEditLot(l.id);
                              }}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <SecondaryButton
                              label="Detay"
                              small
                              icon={<ChevronRight size={14} color={c.text} />}
                              onPress={() => {
                                setOpenLot(null);
                                router.push({ pathname: '/varlik/[key]', params: { key: l.assetKey } });
                              }}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <GoldButton
                              label="Sil"
                              variant="danger"
                              small
                              icon={<Trash2 size={14} color={c.neg} />}
                              onPress={() => {
                                aurumStore.getState().deleteLot(l.id);
                                setOpenLot(null);
                              }}
                            />
                          </View>
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </Panel>
              {filteredSortedLots.length > 10 ? (
                <SecondaryButton
                  label={showAllLots ? 'Daha az göster' : `Tümünü göster (${filteredSortedLots.length})`}
                  small
                  onPress={() => setShowAllLots((v) => !v)}
                />
              ) : null}
            </View>
          ) : null}
        </>
      ) : null}

      {tab === 'debts' ? (
        <>
          <Panel padding={SPACING.base}>
            <View style={{ flexDirection: 'row' }}>
              <View style={{ flex: 1, gap: 4, paddingRight: SPACING.sm }}>
                <AText weight="medium" muted style={{ fontSize: 12 }}>
                  Toplam kalan borç
                </AText>
                <Money minor={d.debtTotals.totalOweTryMinor} size={22} weight="bold" tone="neg" decimals={false} />
              </View>
              <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
              <View style={{ flex: 1, gap: 4, paddingLeft: SPACING.base }}>
                <AText weight="medium" muted style={{ fontSize: 12 }}>
                  Toplam alacak
                </AText>
                <Money minor={d.debtTotals.totalOwedTryMinor} size={22} weight="bold" tone="pos" decimals={false} />
              </View>
            </View>
          </Panel>

          {debts.length === 0 ? (
            <EmptyCard
              title="Henüz borç veya alacak yok"
              text="Abine çeyrek altın borcunu ya da bir arkadaşına verdiğin nakdi ekle; parçalı ödedikçe kaçtan aldığını ve kalanını takip et."
            >
              <GoldButton label="Borç / Alacak ekle" icon={<Plus size={17} color={c.onGold} />} onPress={openDebt} />
            </EmptyCard>
          ) : (
            debts.map((debt) => {
              const s = summarizeDebt(debt, prices);
              const meta = debt.unit === 'TRY' ? null : ASSETS[debt.unit];
              const isTry = meta === null;
              const isOwe = debt.direction === 'owe';
              const expanded = openDebtId === debt.id;

              const dueSoon = Boolean(debt.dueOn && !s.settled && debt.dueOn <= addDaysISO(d.today, 7));

              const progressLabel = isTry
                ? `${formatMoney(s.paidAmount, { decimals: false, hidden })} / ${formatMoney(debt.totalAmount, { decimals: false, hidden })}`
                : `${formatQuantity(s.paidAmount)} / ${formatQuantity(debt.totalAmount)} ${meta!.short}`;

              const remainingLabel = isTry
                ? formatMoney(s.remainingAmount, { decimals: false, hidden })
                : `${formatQuantity(s.remainingAmount)} ${meta!.unit}`;

              return (
                <Panel key={debt.id} gap={SPACING.md}>
                  <Pressable onPress={() => setOpenDebtId(expanded ? null : debt.id)} style={{ gap: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                        <TintIcon name={isTry ? 'Wallet' : 'Coins'} color={isOwe ? c.neg : c.pos} box={38} />
                        <View style={{ flex: 1, gap: 2 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <AText weight="bold" style={{ fontSize: 15.5 }} numberOfLines={1}>
                              {debt.personName}
                            </AText>
                            <View
                              style={{
                                paddingHorizontal: 8,
                                paddingVertical: 2,
                                borderRadius: RADIUS.pill,
                                backgroundColor: isOwe ? c.negSoft : c.posSoft,
                              }}
                            >
                              <AText weight="semibold" style={{ fontSize: 10.5, color: isOwe ? c.neg : c.pos }}>
                                {isOwe ? 'Borcum' : 'Alacağım'}
                              </AText>
                            </View>
                          </View>
                          <AText weight="medium" muted style={{ fontSize: 12 }} numberOfLines={1}>
                            {isTry ? 'TL' : meta!.name}
                            {debt.note ? ` · ${debt.note}` : ''}
                          </AText>
                        </View>
                      </View>
                      {expanded ? <ChevronUp size={17} color={c.muted} /> : <ChevronDown size={17} color={c.muted} />}
                    </View>

                    {debt.dueOn ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <CalendarClock size={12.5} color={dueSoon ? c.warning : c.muted} />
                        <AText weight="medium" style={{ fontSize: 11.5, color: dueSoon ? c.warning : c.muted }}>
                          Vade: {formatDateTR(debt.dueOn)}
                        </AText>
                      </View>
                    ) : null}

                    <ProgressBar value={s.progressPct} color={s.settled ? c.pos : isOwe ? c.gold : c.pos} height={6} />

                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <AText weight="semibold" style={{ fontSize: 13 }}>
                        {progressLabel} {isOwe ? 'ödendi' : 'alındı'} (%{Math.round(s.progressPct * 100)})
                      </AText>
                      <AText weight="bold" tabular style={{ fontSize: 13, color: s.settled ? c.pos : isOwe ? c.neg : c.pos }}>
                        {s.settled ? 'Tamamlandı' : `Kalan: ${remainingLabel}`}
                      </AText>
                    </View>

                    {!isTry ? (
                      <View
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          borderRadius: RADIUS.sm,
                          backgroundColor: c.surface2,
                        }}
                      >
                        <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                          {s.paidAmount > 0
                            ? `Ort. alım: ${formatMoney(s.avgPaidUnitPriceMinor, { decimals: false, hidden })}`
                            : 'Henüz alım yok'}
                        </AText>
                        <AText weight="semibold" tabular style={{ fontSize: 11.5 }}>
                          Kalan ≈ {formatMoney(s.remainingTryMinor, { decimals: false, hidden })}
                        </AText>
                      </View>
                    ) : null}
                  </Pressable>

                  <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
                    {!s.settled ? (
                      <View style={{ flex: 1 }}>
                        <GoldButton
                          label={isOwe ? 'Ödeme / Alım gir' : 'Tahsilat gir'}
                          small
                          variant="soft"
                          icon={<Plus size={14} color={c.gold} />}
                          onPress={() => openDebtPayment(debt.id)}
                        />
                      </View>
                    ) : null}
                    <Pressable
                      onPress={() => setOpenDebtId(expanded ? null : debt.id)}
                      style={{
                        paddingHorizontal: 14,
                        justifyContent: 'center',
                        borderRadius: RADIUS.md,
                        backgroundColor: c.surface2,
                        borderWidth: 1,
                        borderColor: c.border,
                        minHeight: 38,
                      }}
                    >
                      <AText weight="semibold" muted style={{ fontSize: 12 }}>
                        {debt.payments.length} kayıt
                      </AText>
                    </Pressable>
                    <Pressable
                      onPress={() => openDebt(debt.id)}
                      accessibilityLabel="Borcu düzenle"
                      style={{
                        paddingHorizontal: 12,
                        justifyContent: 'center',
                        alignItems: 'center',
                        borderRadius: RADIUS.md,
                        backgroundColor: c.surface2,
                        borderWidth: 1,
                        borderColor: c.border,
                        minHeight: 38,
                      }}
                    >
                      <Pencil size={14} color={c.text} />
                    </Pressable>
                  </View>

                  {expanded ? (
                    <View style={{ gap: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: c.border }}>
                      {debt.payments.length === 0 ? (
                        <AText weight="medium" muted style={{ fontSize: 12 }}>
                          Henüz ödeme kaydı yok.
                        </AText>
                      ) : (
                        debt.payments.map((p) => {
                          const acc = p.fundingAccountId ? accounts.find((a) => a.id === p.fundingAccountId) : undefined;
                          const sourceTag =
                            p.paymentSource === 'portfolio'
                              ? 'Portföyden'
                              : acc
                                ? acc.name
                                : undefined;
                          return (
                            <View
                              key={p.id}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 8,
                                paddingHorizontal: 12,
                                paddingVertical: 10,
                                borderRadius: RADIUS.sm,
                                backgroundColor: c.surface2,
                              }}
                            >
                              <View style={{ flex: 1, gap: 2 }}>
                                <AText weight="semibold" style={{ fontSize: 13 }}>
                                  {isTry
                                    ? formatMoney(p.totalPaidMinor, { decimals: false, hidden })
                                    : `${formatQuantity(p.quantity)} ${meta!.unit} × ${formatMoney(p.unitPriceMinor, { decimals: false, hidden })}`}
                                </AText>
                                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                                  {dayLabelTR(p.occurredOn, d.today)}
                                  {sourceTag ? ` · ${sourceTag}` : ''}
                                  {p.note ? ` · ${p.note}` : ''}
                                </AText>
                              </View>
                              <AText weight="bold" tabular style={{ fontSize: 13 }}>
                                {formatMoney(p.totalPaidMinor, { decimals: false, hidden })}
                              </AText>
                              <Pressable
                                onPress={() => openDebtPayment(debt.id, p.id)}
                                accessibilityLabel="Ödemeyi düzenle"
                                style={{ padding: 4 }}
                              >
                                <Pencil size={14} color={c.muted} />
                              </Pressable>
                              <Pressable
                                onPress={() => aurumStore.getState().deleteDebtPayment(debt.id, p.id)}
                                accessibilityLabel="Ödemeyi sil"
                                style={{ padding: 4 }}
                              >
                                <Trash2 size={14} color={c.neg} />
                              </Pressable>
                            </View>
                          );
                        })
                      )}
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <View style={{ flex: 1 }}>
                          <SecondaryButton
                            label="Borcu düzenle"
                            small
                            icon={<Pencil size={13} color={c.text} />}
                            onPress={() => openDebt(debt.id)}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <GoldButton
                            label="Borcu sil"
                            variant="danger"
                            small
                            icon={<Trash2 size={14} color={c.neg} />}
                            onPress={() => aurumStore.getState().deleteDebt(debt.id)}
                          />
                        </View>
                      </View>
                    </View>
                  ) : null}
                </Panel>
              );
            })
          )}
        </>
      ) : null}
    </Screen>
  );
}
