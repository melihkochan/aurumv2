import { useRouter } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Coins,
  Eye,
  EyeOff,
  FileText,
  FolderLock,
  HandCoins,
  Plus,
  RefreshCw,
  Settings,
  TrendingUp,
  Users,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { NetWorthAreaChart } from '@/components/charts/NetWorthAreaChart';
import { Divider, TxRow } from '@/components/TxRow';
import { AText } from '@/components/ui/AText';
import { Money } from '@/components/ui/Money';
import { LiveDot } from '@/components/ui/LiveDot';
import { DashboardHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { EmptyCard, GoldButton, IconButton, ProgressBar, SecondaryButton } from '@/components/ui/Parts';
import { Screen, SectionTitle } from '@/components/ui/Screen';
import { TintIcon } from '@/components/ui/TintIcon';
import { dayLabelTR, formatDateTR } from '@/domain/dates';
import { cashflowHistory, lotTotalMinor } from '@/domain/engine';
import { ASSETS, ASSET_ORDER } from '@/domain/market';
import { formatMoney, formatQuantity } from '@/domain/money';
import type { AssetLot, DebtPayment, DebtRecord, Transaction } from '@/domain/types';
import { useMarketSync } from '@/lib/marketClient';
import { tap } from '@/lib/haptics';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useDerived } from '@/store/useDerived';
import { useUi } from '@/store/useUi';
import { tintFor, useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

function greeting(): string {
  const h = new Date().getHours();
  if (h < 6) return 'İyi geceler';
  if (h < 12) return 'Günaydın';
  if (h < 18) return 'İyi günler';
  return 'İyi akşamlar';
}

export default function OzetScreen() {
  const c = useColors();
  const router = useRouter();
  const name = useAurum((s) => s.profile.name);
  const hidden = useAurum((s) => s.profile.hideBalances);
  const transactions = useAurum((s) => s.transactions);
  const categories = useAurum((s) => s.categories);
  const accounts = useAurum((s) => s.accounts);
  const lots = useAurum((s) => s.lots);
  const debts = useAurum((s) => s.debts);
  const documents = useAurum((s) => s.documents);
  const prices = useAurum((s) => s.prices);
  const priceSource = useAurum((s) => s.priceSource ?? 'sample');
  const pricesUpdatedAt = useAurum((s) => s.pricesUpdatedAt);
  const priceChanges = useAurum((s) => s.priceChanges ?? {});
  const marketLoading = useMarketSync((s) => s.loading);
  const refreshMarket = useMarketSync((s) => s.refresh);
  const openAdd = useUi((s) => s.openAdd);
  const openAccount = useUi((s) => s.openAccount);
  const openTxDetail = useUi((s) => s.openTxDetail);
  const d = useDerived();

  const history = useMemo(
    () => cashflowHistory(transactions, d.month, 6, lots, debts),
    [transactions, lots, debts, d.month],
  );

  const docCountByTx = useMemo(() => {
    const map = new Map<string, number>();
    for (const doc of documents) {
      if (doc.transactionId) {
        map.set(doc.transactionId, (map.get(doc.transactionId) ?? 0) + 1);
      }
    }
    return map;
  }, [documents]);

  const recent = useMemo(() => {
    type RecentItem =
      | { kind: 'tx'; id: string; occurredOn: string; sortKey: string; tx: Transaction }
      | { kind: 'lot'; id: string; occurredOn: string; sortKey: string; lot: AssetLot }
      | {
          kind: 'dp';
          id: string;
          occurredOn: string;
          sortKey: string;
          debt: DebtRecord;
          payment: DebtPayment;
        };
    const all: RecentItem[] = [];
    for (const t of transactions) {
      if (t.status !== 'done') continue;
      all.push({ kind: 'tx', id: t.id, occurredOn: t.occurredOn, sortKey: t.createdAt, tx: t });
    }
    for (const lot of lots) {
      if (!lot.fundingAccountId) continue;
      all.push({ kind: 'lot', id: `lot-${lot.id}`, occurredOn: lot.occurredOn, sortKey: lot.createdAt, lot });
    }
    for (const debt of debts) {
      for (const p of debt.payments) {
        if (p.paymentSource === 'portfolio' || !p.fundingAccountId) continue;
        all.push({ kind: 'dp', id: `dp-${debt.id}-${p.id}`, occurredOn: p.occurredOn, sortKey: p.createdAt, debt, payment: p });
      }
    }
    return all
      .sort((a, b) =>
        a.occurredOn === b.occurredOn ? b.sortKey.localeCompare(a.sortKey) : b.occurredOn.localeCompare(a.occurredOn),
      )
      .slice(0, 5);
  }, [transactions, lots, debts]);

  const empty = transactions.length === 0 && d.valued.length === 0;
  const heldPnl = d.valued.reduce((s, h) => s + h.unrealizedPnlMinor, 0);
  const topShares = d.expenseShares.slice(0, 3);
  const hasAlert = d.upcoming.length > 0 || (d.cf.incomeMinor > 0 && d.cf.expenseMinor > d.cf.incomeMinor * 0.8);
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archived), [accounts]);
  const [selectedWalletId, setSelectedWalletId] = useState<'all' | string>('all');
  const [walletMenuOpen, setWalletMenuOpen] = useState(false);
  const selectedWalletAccount =
    selectedWalletId === 'all' ? undefined : activeAccounts.find((a) => a.id === selectedWalletId);
  const walletBalanceMinor = selectedWalletAccount
    ? (d.balances[selectedWalletAccount.id] ?? 0)
    : d.nw.totalMinor;
  const walletCurrency = selectedWalletAccount ? selectedWalletAccount.currency : 'TRY';

  const header = (
    <DashboardHeader
      title={name ? `${greeting()}, ${name}` : greeting()}
      subtitle={formatDateTR(d.today)}
      right={
        <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
            <Pressable
              onPress={() => aurumStore.getState().setProfile({ hideBalances: !hidden })}
              accessibilityLabel={hidden ? 'Bakiyeleri göster' : 'Bakiyeleri gizle'}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: RADIUS.pill,
                backgroundColor: c.surface2,
                borderWidth: 1,
                borderColor: c.border,
              }}
            >
              <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                {hidden ? 'Gizli' : 'Görünür'}
              </AText>
            </Pressable>
          <IconButton
            accessibilityLabel="Bildirimler"
            badgeDot={hasAlert}
            onPress={() => router.push('/bildirimler')}
          >
            <Bell size={17} color={c.text} strokeWidth={1.8} />
          </IconButton>
          <IconButton accessibilityLabel="Ayarlar" onPress={() => router.push('/ayarlar')}>
            <Settings size={17} color={c.text} strokeWidth={1.8} />
          </IconButton>
        </View>
      }
    />
  );

  return (
    <Screen header={header}>
      {/* BeUI-Inspired Aurum Wallet Card Hero */}
      <View style={{ gap: SPACING.base, paddingTop: SPACING.xs }}>
        <Panel
          padding={SPACING.base}
          gap={SPACING.base}
          style={{
            borderColor: selectedWalletAccount?.cardColor ? `${selectedWalletAccount.cardColor}55` : c.goldBorder,
          }}
        >
          {/* Top Row: Account Selector Dropdown Trigger + Eye + Plus */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Pressable
              onPress={() => {
                tap();
                setWalletMenuOpen((o) => !o);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: RADIUS.pill,
                backgroundColor: c.surface2,
                borderWidth: 1,
                borderColor: walletMenuOpen ? c.goldBorder : c.border,
                maxWidth: '72%',
              }}
            >
              <View
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 7,
                  backgroundColor: selectedWalletAccount?.cardColor ?? c.gold,
                }}
              />
              <AText weight="semibold" style={{ fontSize: 13 }} numberOfLines={1}>
                {selectedWalletAccount ? selectedWalletAccount.name : 'Ana Cüzdan (Net)'}
              </AText>
              {walletMenuOpen ? <ChevronUp size={14} color={c.gold} /> : <ChevronDown size={14} color={c.muted} />}
            </Pressable>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Pressable
                onPress={() => {
                  tap();
                  aurumStore.getState().setProfile({ hideBalances: !hidden });
                }}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: hidden ? c.goldSoft : c.surface2,
                  borderWidth: 1,
                  borderColor: hidden ? c.goldBorder : c.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {hidden ? <EyeOff size={15} color={c.gold} /> : <Eye size={15} color={c.muted} />}
              </Pressable>
              <Pressable
                onPress={() => openAdd('expense')}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: c.goldSoft,
                  borderWidth: 1,
                  borderColor: c.goldBorder,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Plus size={16} color={c.gold} strokeWidth={2.2} />
              </Pressable>
            </View>
          </View>

          {/* Animated Wallet Account Dropdown List */}
          {walletMenuOpen ? (
            <View
              style={{
                borderRadius: RADIUS.md,
                backgroundColor: c.surface2,
                borderWidth: 1,
                borderColor: c.border,
                overflow: 'hidden',
              }}
            >
              <Pressable
                onPress={() => {
                  tap();
                  setSelectedWalletId('all');
                  setWalletMenuOpen(false);
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  backgroundColor: selectedWalletId === 'all' ? c.goldSoft : 'transparent',
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.gold }} />
                  <View style={{ flex: 1 }}>
                    <AText weight="semibold" style={{ fontSize: 13 }}>
                      Ana Cüzdan (Net)
                    </AText>
                    <AText muted style={{ fontSize: 10.5 }}>
                      Nakit + Altın/FX ± Borçlar
                    </AText>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Money minor={d.nw.totalMinor} size={13} weight="bold" decimals={false} animated={false} />
                  {selectedWalletId === 'all' ? <Check size={14} color={c.gold} /> : null}
                </View>
              </Pressable>

              {activeAccounts.map((acc) => {
                const isSel = selectedWalletId === acc.id;
                const bal = d.balances[acc.id] ?? 0;
                const dotColor = acc.cardColor ?? c.gold;
                return (
                  <Pressable
                    key={acc.id}
                    onPress={() => {
                      tap();
                      setSelectedWalletId(acc.id);
                      setWalletMenuOpen(false);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      borderTopWidth: 1,
                      borderTopColor: c.border,
                      backgroundColor: isSel ? c.goldSoft : 'transparent',
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dotColor }} />
                      <View style={{ flex: 1 }}>
                        <AText weight="semibold" style={{ fontSize: 13 }} numberOfLines={1}>
                          {acc.bankName || acc.name}
                        </AText>
                        <AText muted style={{ fontSize: 10.5 }} numberOfLines={1}>
                          {acc.kind === 'bank' ? 'Banka' : acc.kind === 'card' ? 'Kredi Kartı' : 'Nakit'} · {acc.currency}
                        </AText>
                      </View>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Money
                        minor={bal}
                        currency={acc.currency}
                        size={13}
                        weight="bold"
                        tone={bal < 0 ? 'neg' : 'default'}
                        decimals={false}
                        animated={false}
                      />
                      {isSel ? <Check size={14} color={c.gold} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {/* Center Balance + Trend Pill */}
          <View style={{ alignItems: 'center', gap: 6, paddingVertical: 4 }}>
            <AText weight="medium" muted style={{ fontSize: 12 }}>
              {selectedWalletAccount
                ? `${selectedWalletAccount.currency} Güncel Bakiye`
                : `Toplam Net Varlık${d.nw.debtsPayableMinor > 0 || d.nw.receivablesMinor > 0 ? ' · Borç & Alacak Dahil' : ''}`}
            </AText>
            <Money minor={walletBalanceMinor} currency={walletCurrency} size={38} weight="bold" />
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: RADIUS.pill,
                backgroundColor: d.cf.netMinor >= 0 ? c.posSoft : c.negSoft,
              }}
            >
              <TrendingUp size={13} color={d.cf.netMinor >= 0 ? c.pos : c.neg} />
              <AText
                weight="bold"
                tabular
                style={{ fontSize: 12, color: d.cf.netMinor >= 0 ? c.pos : c.neg }}
              >
                Bu ay net: {formatMoney(d.cf.netMinor, { signed: true, decimals: false, hidden })}
              </AText>
            </View>
          </View>

          {/* 4 Circular Quick Action Buttons */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-around', paddingTop: 2 }}>
            {[
              {
                key: 'expense',
                label: 'Gider',
                icon: <ArrowUpRight size={18} color={c.text} />,
                onPress: () => openAdd('expense'),
              },
              {
                key: 'income',
                label: 'Gelir',
                icon: <ArrowDownLeft size={18} color={c.pos} />,
                onPress: () => openAdd('income'),
              },
              {
                key: 'asset',
                label: 'Altın/FX',
                icon: <Coins size={18} color={c.gold} />,
                onPress: () => openAdd('asset'),
              },
              {
                key: 'debts',
                label: 'Borçlar',
                icon: <HandCoins size={18} color={c.text} />,
                onPress: () => {
                  useUi.getState().setKasaTabIntent('debts');
                  router.push('/kasa?tab=debts');
                },
              },
            ].map((act) => (
              <Pressable
                key={act.key}
                onPress={act.onPress}
                style={({ pressed }) => ({ alignItems: 'center', gap: 6, opacity: pressed ? 0.72 : 1 })}
              >
                <View
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 24,
                    backgroundColor: c.surface2,
                    borderWidth: 1,
                    borderColor: c.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {act.icon}
                </View>
                <AText weight="semibold" style={{ fontSize: 11.5 }}>
                  {act.label}
                </AText>
              </Pressable>
            ))}
          </View>
        </Panel>

        {!empty ? <NetWorthAreaChart currentNetWorthMinor={d.nw.totalMinor} history={history} hidden={hidden} /> : null}

        <View
          style={{
            flexDirection: 'row',
            borderTopWidth: 1,
            borderBottomWidth: 1,
            borderColor: c.border,
            paddingVertical: SPACING.md,
          }}
        >
          <View style={{ flex: 1, gap: 3, paddingRight: SPACING.sm }}>
            <AText weight="medium" muted style={{ fontSize: 11.5 }}>
              Nakit
            </AText>
            <Money minor={d.nw.liquidMinor} size={14} weight="semibold" decimals={false} />
          </View>
          <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
          <View style={{ flex: 1, gap: 3, paddingHorizontal: SPACING.md }}>
            <AText weight="medium" muted style={{ fontSize: 11.5 }}>
              Altın &amp; Döviz
            </AText>
            <Money minor={d.nw.assetsMinor} size={14} weight="semibold" decimals={false} />
          </View>
          <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
          <View style={{ flex: 1, gap: 3, paddingLeft: SPACING.md }}>
            <AText weight="medium" muted style={{ fontSize: 11.5 }}>
              Kâr / Zarar
            </AText>
            <Money minor={heldPnl} size={14} weight="semibold" tone="auto" signed decimals={false} />
          </View>
        </View>
      </View>

      {/* İlk Açılış Boş Durum */}
      {empty ? (
        <EmptyCard
          title="Aurum’a hoş geldin"
          text="İlk hesabını açarak ya da bir işlem ekleyerek başla."
        >
          <View style={{ gap: SPACING.sm }}>
            <GoldButton label="İlk işlemi ekle" onPress={() => openAdd('income')} />
            <SecondaryButton label="İlk hesabı ekle" onPress={openAccount} />
          </View>
        </EmptyCard>
      ) : null}

      {/* Bu Ay Özeti */}
      <View style={{ gap: SPACING.sm }}>
        <SectionTitle
          title="Bu ay"
          right={
            <Pressable onPress={() => router.push('/analiz')} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
              <AText weight="semibold" style={{ fontSize: 12.5, color: c.gold }}>
                Analiz
              </AText>
              <ChevronRight size={14} color={c.gold} />
            </Pressable>
          }
        />
        <Panel padding={SPACING.base} gap={SPACING.md}>
          <View style={{ flexDirection: 'row' }}>
            <View style={{ flex: 1, gap: 4, paddingRight: SPACING.sm }}>
              <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                Gelir
              </AText>
              <Money minor={d.cf.incomeMinor} size={16} weight="bold" tone="pos" decimals={false} />
            </View>
            <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
            <View style={{ flex: 1, gap: 4, paddingHorizontal: SPACING.md }}>
              <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                Gider
              </AText>
              <Money minor={d.cf.expenseMinor} size={16} weight="bold" tone="neg" decimals={false} />
            </View>
            <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
            <View style={{ flex: 1, gap: 4, paddingLeft: SPACING.md }}>
              <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                Net
              </AText>
              <Money minor={d.cf.netMinor} size={16} weight="bold" tone="auto" signed decimals={false} />
            </View>
          </View>

          <ProgressBar
            value={d.cf.incomeMinor > 0 ? d.cf.expenseMinor / d.cf.incomeMinor : 0}
            color={d.cf.expenseMinor > d.cf.incomeMinor ? c.neg : c.gold}
            height={5}
          />

          {d.projection.expenseMinor > 0 || d.projection.incomeMinor > 0 ? (
            <AText weight="medium" muted style={{ fontSize: 12 }}>
              Ay sonuna kadar beklenen: {formatMoney(d.projection.incomeMinor, { decimals: false, hidden })} gelir ·{' '}
              {formatMoney(d.projection.expenseMinor, { decimals: false, hidden })} gider
            </AText>
          ) : null}
        </Panel>
      </View>

      {/* Bağlamsal Hızlı Kısayollar */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SPACING.sm, paddingRight: 16 }}>
        <Pressable
          onPress={() => router.push('/ortak-borclar' as never)}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 13,
            paddingVertical: 9,
            borderRadius: RADIUS.pill,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.goldBorder,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Users size={14} color={c.gold} strokeWidth={1.9} />
          <AText weight="semibold" style={{ fontSize: 12.5 }}>
            Ortak Borç
          </AText>
        </Pressable>

        <Pressable
          onPress={() => router.push('/belgeler')}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 13,
            paddingVertical: 9,
            borderRadius: RADIUS.pill,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: documents.length > 0 ? c.goldBorder : c.border,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <FolderLock size={14} color={c.gold} strokeWidth={1.9} />
          <AText weight="semibold" style={{ fontSize: 12.5 }}>
            Belgeler{documents.length > 0 ? ` (${documents.length})` : ''}
          </AText>
        </Pressable>

        <Pressable
          onPress={() => {
            useUi.getState().setKasaTabIntent('debts');
            router.push('/kasa?tab=debts');
          }}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 13,
            paddingVertical: 9,
            borderRadius: RADIUS.pill,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: d.debtTotals.activeCount > 0 ? c.goldBorder : c.border,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <ArrowLeftRight size={14} color={c.gold} strokeWidth={1.9} />
          <AText weight="semibold" style={{ fontSize: 12.5 }}>
            Borçlar{d.debtTotals.activeCount > 0 ? ` (${d.debtTotals.activeCount})` : ''}
          </AText>
        </Pressable>

        <Pressable
          onPress={() => router.push('/analiz')}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 13,
            paddingVertical: 9,
            borderRadius: RADIUS.pill,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.border,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <BarChart3 size={14} color={c.pos} strokeWidth={1.9} />
          <AText weight="semibold" style={{ fontSize: 12.5 }}>
            Analiz
          </AText>
        </Pressable>

        <Pressable
          onPress={() => router.push('/piyasa')}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 13,
            paddingVertical: 9,
            borderRadius: RADIUS.pill,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.border,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <TrendingUp size={14} color={c.gold} strokeWidth={1.9} />
          <AText weight="semibold" style={{ fontSize: 12.5 }}>
            Piyasa
          </AText>
        </Pressable>

        <Pressable
          onPress={() => router.push('/takvim')}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 13,
            paddingVertical: 9,
            borderRadius: RADIUS.pill,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.border,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <CalendarDays size={14} color={c.gold} strokeWidth={1.9} />
          <AText weight="semibold" style={{ fontSize: 12.5 }}>
            Takvim
          </AText>
        </Pressable>

        <Pressable
          onPress={() => router.push('/notlar')}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 13,
            paddingVertical: 9,
            borderRadius: RADIUS.pill,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.border,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <FileText size={14} color={c.muted} strokeWidth={1.9} />
          <AText weight="semibold" style={{ fontSize: 12.5 }}>
            Notlar &amp; Liste
          </AText>
        </Pressable>
      </ScrollView>

      {/* Piyasa Şeridi */}
      <View style={{ gap: SPACING.sm }}>
        <SectionTitle
          title="Piyasa"
          right={
            <Pressable
              onPress={() => void refreshMarket(true)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: RADIUS.pill,
                backgroundColor: priceSource === 'live' ? c.goldSoft : c.surface2,
                borderWidth: 1,
                borderColor: priceSource === 'live' ? c.goldBorder : c.border,
                opacity: pressed ? 0.72 : 1,
              })}
            >
              <LiveDot active={priceSource === 'live'} size={6} />
              <AText
                weight="semibold"
                tabular
                style={{ fontSize: 11, color: priceSource === 'live' ? c.gold : c.muted }}
              >
                {marketLoading
                  ? 'Güncelleniyor...'
                  : priceSource === 'live' && pricesUpdatedAt
                    ? `Canlı · ${new Date(pricesUpdatedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`
                    : 'Örnek fiyat · Yenile'}
              </AText>
              <RefreshCw size={10.5} color={priceSource === 'live' ? c.gold : c.muted} strokeWidth={2.1} />
            </Pressable>
          }
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SPACING.sm, paddingRight: 16 }}>
          {ASSET_ORDER.map((k) => {
            const chg = priceChanges[k];
            const hasChg = typeof chg === 'number' && Number.isFinite(chg) && chg !== 0;
            const isUp = (chg ?? 0) > 0;
            return (
              <Pressable
                key={k}
                onPress={() => router.push({ pathname: '/piyasa', params: { asset: k } })}
                style={({ pressed }) => ({ opacity: pressed ? 0.78 : 1 })}
              >
                <Panel padding={12} gap={4} style={{ minWidth: 122 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                      {ASSETS[k].short}
                    </AText>
                    {hasChg ? (
                      <AText
                        weight="semibold"
                        tabular
                        style={{ fontSize: 10.5, color: isUp ? c.pos : c.neg }}
                      >
                        {`${isUp ? '+' : ''}${chg.toFixed(2).replace('.', ',')}%`}
                      </AText>
                    ) : null}
                  </View>
                  <AText weight="bold" tabular style={{ fontSize: 15 }}>
                    {formatMoney(prices[k] ?? 0, { decimals: k === 'usd' || k === 'eur' })}
                  </AText>
                </Panel>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Harcama Dağılımı Özeti */}
      {topShares.length > 0 ? (
        <View style={{ gap: SPACING.sm }}>
          <SectionTitle
            title="Harcama dağılımı"
            right={
              <Pressable onPress={() => router.push('/analiz')} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                <AText weight="semibold" style={{ fontSize: 12.5, color: c.gold }}>
                  Detay
                </AText>
                <ChevronRight size={14} color={c.gold} />
              </Pressable>
            }
          />
          <Panel gap={SPACING.md}>
            {topShares.map((s) => (
              <View key={s.categoryId} style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <AText weight="semibold" style={{ fontSize: 13 }}>
                    {s.name}
                  </AText>
                  <AText weight="semibold" tabular style={{ fontSize: 12.5 }}>
                    %{Math.round(s.share * 100)} · {formatMoney(s.amountMinor, { decimals: false, hidden })}
                  </AText>
                </View>
                <ProgressBar value={s.share} color={tintFor(s.categoryId)} height={5} />
              </View>
            ))}
          </Panel>
        </View>
      ) : null}

      {/* Borç & Alacak Özeti */}
      {d.debtTotals.activeCount > 0 ? (
        <Panel onPress={() => router.push('/kasa?tab=debts')} gap={10}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <AText weight="bold" style={{ fontSize: 14 }}>
              Borç &amp; Alacak ({d.debtTotals.activeCount})
            </AText>
            <AText weight="semibold" style={{ fontSize: 12.5, color: c.gold }}>
              Kasada aç →
            </AText>
          </View>
          <View style={{ flexDirection: 'row' }}>
            <View style={{ flex: 1, gap: 2, paddingRight: SPACING.md }}>
              <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                Kalan borç
              </AText>
              <Money minor={d.debtTotals.totalOweTryMinor} tone="neg" size={16} weight="bold" decimals={false} />
            </View>
            <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
            <View style={{ flex: 1, gap: 2, paddingLeft: SPACING.base }}>
              <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                Alacak
              </AText>
              <Money minor={d.debtTotals.totalOwedTryMinor} tone="pos" size={16} weight="bold" decimals={false} />
            </View>
          </View>
        </Panel>
      ) : null}

      {/* Yaklaşan Ödemeler */}
      {d.upcoming.length > 0 ? (
        <View style={{ gap: SPACING.sm }}>
          <SectionTitle
            title="Yaklaşan ödemeler"
            right={
              <Pressable onPress={() => router.push('/takvim')} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                <AText weight="semibold" style={{ fontSize: 12.5, color: c.gold }}>
                  Takvim
                </AText>
                <ChevronRight size={14} color={c.gold} />
              </Pressable>
            }
          />
          <Panel padding={4}>
            {d.upcoming.slice(0, 4).map((u, i) => (
              <View key={`${u.rule.id}-${u.date}`} style={{ paddingHorizontal: SPACING.md }}>
                {i > 0 ? <Divider /> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.md, paddingVertical: 11 }}>
                  <TintIcon name={u.rule.kind === 'income' ? 'Banknote' : 'Repeat'} colorKey={u.rule.categoryId ?? u.rule.kind} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AText weight="semibold" style={{ fontSize: 14 }} numberOfLines={1}>
                      {u.rule.name}
                    </AText>
                    <AText weight="medium" muted style={{ fontSize: 12 }}>
                      {dayLabelTR(u.date, d.today)}
                      {u.installmentLabel ? ` · ${u.installmentLabel} taksit` : ''}
                    </AText>
                  </View>
                  <Money
                    minor={u.rule.kind === 'income' ? u.rule.amountMinor : -u.rule.amountMinor}
                    signed={u.rule.kind === 'income'}
                    tone="auto"
                    weight="bold"
                    size={14}
                  />
                </View>
              </View>
            ))}
          </Panel>
        </View>
      ) : null}

      {/* Son İşlemler */}
      {recent.length > 0 ? (
        <View style={{ gap: SPACING.sm }}>
          <SectionTitle
            title="Son işlemler"
            right={
              <Pressable onPress={() => router.push('/islemler')} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                <AText weight="semibold" style={{ fontSize: 12.5, color: c.gold }}>
                  Tümü
                </AText>
                <ChevronRight size={14} color={c.gold} />
              </Pressable>
            }
          />
          <Panel padding={4}>
            {recent.map((item, i) => (
              <View key={item.id} style={{ paddingHorizontal: SPACING.md }}>
                {i > 0 ? <Divider /> : null}
                {item.kind === 'tx' ? (
                  <Pressable onPress={() => openTxDetail(item.tx.id)} style={({ pressed }) => ({ opacity: pressed ? 0.72 : 1 })}>
                    <TxRow
                      tx={item.tx}
                      categories={categories}
                      accounts={accounts}
                      today={d.today}
                      showDay
                      attachmentCount={docCountByTx.get(item.tx.id) ?? 0}
                    />
                  </Pressable>
                ) : item.kind === 'lot' ? (
                  <Pressable
                    onPress={() => router.push({ pathname: '/varlik/[key]', params: { key: item.lot.assetKey } })}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                      paddingVertical: 11,
                      opacity: pressed ? 0.72 : 1,
                    })}
                  >
                    <View
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 12,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: c.goldSoft,
                      }}
                    >
                      <Coins size={16} color={c.gold} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <AText weight="semibold" numberOfLines={1} style={{ fontSize: 14 }}>
                        {ASSETS[item.lot.assetKey].name} · {item.lot.side === 'buy' ? 'Alış' : 'Satış'}
                      </AText>
                      <AText weight="medium" muted numberOfLines={1} style={{ fontSize: 12 }}>
                        {dayLabelTR(item.lot.occurredOn, d.today)} · {formatQuantity(item.lot.quantity)}{' '}
                        {ASSETS[item.lot.assetKey].unit}
                        {item.lot.fundingAccountId
                          ? ` · ${accounts.find((a) => a.id === item.lot.fundingAccountId)?.name ?? 'Hesap'}`
                          : ''}
                      </AText>
                    </View>
                    <Money
                      minor={item.lot.side === 'buy' ? -lotTotalMinor(item.lot) : lotTotalMinor(item.lot)}
                      tone={item.lot.side === 'buy' ? 'neg' : 'pos'}
                      signed
                      weight="bold"
                      size={14}
                      decimals={false}
                    />
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={() => {
                      useUi.getState().setKasaTabIntent('debts');
                      router.push('/kasa?tab=debts');
                    }}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                      paddingVertical: 11,
                      opacity: pressed ? 0.72 : 1,
                    })}
                  >
                    <View
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 12,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: item.debt.direction === 'owe' ? c.negSoft : c.posSoft,
                      }}
                    >
                      <HandCoins size={16} color={item.debt.direction === 'owe' ? c.neg : c.pos} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <AText weight="semibold" numberOfLines={1} style={{ fontSize: 14 }}>
                        {item.debt.personName} · {item.debt.direction === 'owe' ? 'Borç ödemesi' : 'Tahsilat'}
                      </AText>
                      <AText weight="medium" muted numberOfLines={1} style={{ fontSize: 12 }}>
                        {dayLabelTR(item.payment.occurredOn, d.today)}
                        {item.payment.fundingAccountId
                          ? ` · ${accounts.find((a) => a.id === item.payment.fundingAccountId)?.name ?? 'Hesap'}`
                          : ''}
                      </AText>
                    </View>
                    <Money
                      minor={item.debt.direction === 'owe' ? -item.payment.totalPaidMinor : item.payment.totalPaidMinor}
                      tone={item.debt.direction === 'owe' ? 'neg' : 'pos'}
                      signed
                      weight="bold"
                      size={14}
                      decimals={false}
                    />
                  </Pressable>
                )}
              </View>
            ))}
          </Panel>
        </View>
      ) : null}
    </Screen>
  );
}
