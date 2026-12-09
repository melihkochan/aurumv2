import { useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight, Coins, HandCoins, Plus, Search } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { Divider, TxRow } from '@/components/TxRow';
import { AText } from '@/components/ui/AText';
import { Chip, ChipRow, Field, Segmented } from '@/components/ui/Controls';
import { Money } from '@/components/ui/Money';
import { HeaderActionPill, MainSectionHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { EmptyCard, GoldButton, IconButton, SecondaryButton } from '@/components/ui/Parts';
import { Screen } from '@/components/ui/Screen';
import { TintIcon } from '@/components/ui/TintIcon';
import { addMonthsKey, dayLabelTR, formatMonthTR, monthKey, todayISO } from '@/domain/dates';
import { lotTotalMinor, monthlyCashflow, monthlyOutflowBreakdown, nextOccurrence } from '@/domain/engine';
import { ASSETS } from '@/domain/market';
import { formatMoney, formatQuantity } from '@/domain/money';
import type { AssetLot, DebtPayment, DebtRecord, Recurring, Transaction } from '@/domain/types';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

type View_ = 'list' | 'recurring';
type FilterKind = 'all' | 'income' | 'expense' | 'transfer' | 'attached' | 'gold_debt';
const PAGE_SIZE = 25;

type TimelineEntry =
  | { kind: 'tx'; id: string; occurredOn: string; sortKey: string; tx: Transaction }
  | { kind: 'lot'; id: string; occurredOn: string; sortKey: string; lot: AssetLot }
  | {
      kind: 'debt_payment';
      id: string;
      occurredOn: string;
      sortKey: string;
      debt: DebtRecord;
      payment: DebtPayment;
    };

export default function IslemlerScreen() {
  const c = useColors();
  const router = useRouter();
  const today = todayISO();
  const [view, setView] = useState<View_>('list');
  const [month, setMonth] = useState(monthKey(today));
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterKind>('all');
  const [limit, setLimit] = useState(PAGE_SIZE);

  const transactions = useAurum((s) => s.transactions);
  const categories = useAurum((s) => s.categories);
  const accounts = useAurum((s) => s.accounts);
  const lots = useAurum((s) => s.lots);
  const debts = useAurum((s) => s.debts);
  const recurring = useAurum((s) => s.recurring);
  const documents = useAurum((s) => s.documents);
  const hidden = useAurum((s) => s.profile.hideBalances);
  const openAdd = useUi((s) => s.openAdd);
  const openTxDetail = useUi((s) => s.openTxDetail);
  const setKasaTabIntent = useUi((s) => s.setKasaTabIntent);

  const docCountByTx = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of documents) {
      if (d.transactionId) map.set(d.transactionId, (map.get(d.transactionId) ?? 0) + 1);
    }
    return map;
  }, [documents]);

  const monthEntries = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    const items: TimelineEntry[] = [];

    if (filter !== 'gold_debt') {
      for (const t of transactions) {
        if (monthKey(t.occurredOn) !== month) continue;
        if (filter === 'income' && t.kind !== 'income') continue;
        if (filter === 'expense' && t.kind !== 'expense') continue;
        if (filter === 'transfer' && t.kind !== 'transfer') continue;
        if (filter === 'attached' && (docCountByTx.get(t.id) ?? 0) === 0) continue;
        if (q) {
          const cat = categories.find((x) => x.id === t.categoryId)?.name ?? '';
          const acc = accounts.find((a) => a.id === t.accountId)?.name ?? '';
          const sub = t.subcategory ?? '';
          const lineMatch = (t.lineItems ?? []).some((li) => li.label.toLocaleLowerCase('tr-TR').includes(q));
          const hit =
            (t.note ?? '').toLocaleLowerCase('tr-TR').includes(q) ||
            cat.toLocaleLowerCase('tr-TR').includes(q) ||
            sub.toLocaleLowerCase('tr-TR').includes(q) ||
            acc.toLocaleLowerCase('tr-TR').includes(q) ||
            lineMatch;
          if (!hit) continue;
        }
        items.push({ kind: 'tx', id: t.id, occurredOn: t.occurredOn, sortKey: t.createdAt, tx: t });
      }
    }

    if (filter === 'all' || filter === 'gold_debt' || filter === 'expense' || filter === 'income') {
      for (const lot of lots) {
        if (monthKey(lot.occurredOn) !== month) continue;
        if (filter === 'expense' && (lot.side !== 'buy' || !lot.fundingAccountId)) continue;
        if (filter === 'income' && (lot.side !== 'sell' || !lot.fundingAccountId)) continue;
        const meta = ASSETS[lot.assetKey];
        if (q) {
          const acc = lot.fundingAccountId ? accounts.find((a) => a.id === lot.fundingAccountId)?.name ?? '' : '';
          const hit =
            meta.name.toLocaleLowerCase('tr-TR').includes(q) ||
            (lot.note ?? '').toLocaleLowerCase('tr-TR').includes(q) ||
            acc.toLocaleLowerCase('tr-TR').includes(q) ||
            'altın döviz portföy'.includes(q);
          if (!hit) continue;
        }
        items.push({ kind: 'lot', id: `lot-${lot.id}`, occurredOn: lot.occurredOn, sortKey: lot.createdAt, lot });
      }

      for (const debt of debts) {
        const meta = debt.unit !== 'TRY' ? ASSETS[debt.unit] : undefined;
        for (const p of debt.payments) {
          if (monthKey(p.occurredOn) !== month) continue;
          if (filter === 'expense' && (debt.direction !== 'owe' || p.paymentSource === 'portfolio' || !p.fundingAccountId)) {
            continue;
          }
          if (filter === 'income' && (debt.direction !== 'owed' || p.paymentSource === 'portfolio' || !p.fundingAccountId)) {
            continue;
          }
          if (q) {
            const acc = p.fundingAccountId ? accounts.find((a) => a.id === p.fundingAccountId)?.name ?? '' : '';
            const hit =
              debt.personName.toLocaleLowerCase('tr-TR').includes(q) ||
              (p.note ?? '').toLocaleLowerCase('tr-TR').includes(q) ||
              (meta?.name ?? 'TL').toLocaleLowerCase('tr-TR').includes(q) ||
              acc.toLocaleLowerCase('tr-TR').includes(q) ||
              'borç ödeme tahsilat'.includes(q);
            if (!hit) continue;
          }
          items.push({
            kind: 'debt_payment',
            id: `dp-${debt.id}-${p.id}`,
            occurredOn: p.occurredOn,
            sortKey: p.createdAt,
            debt,
            payment: p,
          });
        }
      }
    }

    return items.sort((a, b) =>
      a.occurredOn === b.occurredOn ? b.sortKey.localeCompare(a.sortKey) : b.occurredOn.localeCompare(a.occurredOn),
    );
  }, [transactions, lots, debts, month, query, filter, categories, accounts, docCountByTx]);

  const cf = useMemo(() => monthlyCashflow(transactions, month, lots, debts), [transactions, lots, debts, month]);
  const outflow = useMemo(
    () => monthlyOutflowBreakdown(transactions, debts, lots, month),
    [transactions, debts, lots, month],
  );
  const showOutflowStrip =
    outflow.assetBuyMinor > 0 ||
    outflow.assetSellMinor > 0 ||
    outflow.debtPaidTotalMinor > 0 ||
    outflow.debtCollectedMinor > 0;

  const visibleEntries = monthEntries.slice(0, limit);
  const hasMore = monthEntries.length > limit;

  const groups = useMemo(() => {
    const map = new Map<string, TimelineEntry[]>();
    for (const item of visibleEntries) map.set(item.occurredOn, [...(map.get(item.occurredOn) ?? []), item]);
    return [...map.entries()];
  }, [visibleEntries]);

  const isCurrent = month === monthKey(today);

  return (
    <Screen
      header={
        <MainSectionHeader
          title="İşlemler"
          subtitle={
            view === 'list'
              ? `${formatMonthTR(month)} · ${monthEntries.length} kayıt`
              : `${recurring.length} tekrarlayan plan`
          }
          right={
            <HeaderActionPill
              label={view === 'recurring' ? 'Plan ekle' : 'Ekle'}
              icon={<Plus size={14} color={c.gold} strokeWidth={2.2} />}
              onPress={() => openAdd('expense')}
              accessibilityLabel={view === 'recurring' ? 'Tekrarlayan plan ekle' : 'Yeni işlem ekle'}
            />
          }
        />
      }
    >
      <Segmented
        options={[
          { key: 'list', label: 'Hareketler' },
          { key: 'recurring', label: `Tekrarlayanlar${recurring.length ? ` (${recurring.length})` : ''}` },
        ]}
        value={view}
        onChange={setView}
      />

      {view === 'list' ? (
        <>
          <Panel padding={SPACING.base} gap={SPACING.md}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <IconButton accessibilityLabel="Önceki ay" size={34} onPress={() => setMonth((m) => addMonthsKey(m, -1))}>
                <ChevronLeft size={17} color={c.text} />
              </IconButton>
              <AText weight="bold" style={{ fontSize: 15.5 }}>
                {formatMonthTR(month)}
              </AText>
              <IconButton
                accessibilityLabel="Sonraki ay"
                size={34}
                onPress={() => !isCurrent && setMonth((m) => addMonthsKey(m, 1))}
              >
                <ChevronRight size={17} color={c.text} style={{ opacity: isCurrent ? 0.25 : 1 }} />
              </IconButton>
            </View>
            <View style={{ height: 1, backgroundColor: c.border }} />
            <View style={{ flexDirection: 'row' }}>
              <View style={{ flex: 1, gap: 4, paddingRight: SPACING.sm }}>
                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                  Gelir
                </AText>
                <Money minor={cf.incomeMinor} tone="pos" weight="bold" size={15} decimals={false} />
              </View>
              <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
              <View style={{ flex: 1, gap: 4, paddingHorizontal: SPACING.md }}>
                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                  Gider
                </AText>
                <Money minor={cf.expenseMinor} tone="neg" weight="bold" size={15} decimals={false} />
              </View>
              <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
              <View style={{ flex: 1, gap: 4, paddingLeft: SPACING.md }}>
                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                  Net
                </AText>
                <Money minor={cf.netMinor} tone="auto" signed weight="bold" size={15} decimals={false} />
              </View>
            </View>
            {showOutflowStrip ? (
              <View
                style={{
                  gap: 6,
                  paddingTop: SPACING.sm,
                  borderTopWidth: 1,
                  borderTopColor: c.border,
                }}
              >
                <View style={{ flexDirection: 'row', gap: SPACING.xs }}>
                  {outflow.assetBuyMinor > 0 ? (
                    <View
                      style={{
                        flex: 1,
                        minWidth: 0,
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        borderRadius: RADIUS.sm,
                        backgroundColor: c.surface2,
                        gap: 2,
                      }}
                    >
                      <AText weight="medium" muted style={{ fontSize: 10.5 }} numberOfLines={1}>
                        Altın / Döviz alım
                      </AText>
                      <AText
                        weight="bold"
                        tabular
                        style={{ fontSize: 13, color: c.gold }}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.75}
                      >
                        {formatMoney(outflow.assetBuyMinor, { decimals: false, hidden })}
                      </AText>
                    </View>
                  ) : null}
                  {outflow.debtPaidTotalMinor > 0 ? (
                    <View
                      style={{
                        flex: 1,
                        minWidth: 0,
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        borderRadius: RADIUS.sm,
                        backgroundColor: c.surface2,
                        gap: 2,
                      }}
                    >
                      <AText weight="medium" muted style={{ fontSize: 10.5 }} numberOfLines={1}>
                        Borç ödemesi
                      </AText>
                      <AText
                        weight="bold"
                        tabular
                        style={{ fontSize: 13, color: c.warning }}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.75}
                      >
                        {formatMoney(outflow.debtPaidTotalMinor, { decimals: false, hidden })}
                      </AText>
                    </View>
                  ) : null}
                  {outflow.debtCollectedMinor > 0 ? (
                    <View
                      style={{
                        flex: 1,
                        minWidth: 0,
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        borderRadius: RADIUS.sm,
                        backgroundColor: c.surface2,
                        gap: 2,
                      }}
                    >
                      <AText weight="medium" muted style={{ fontSize: 10.5 }} numberOfLines={1}>
                        Tahsilat
                      </AText>
                      <AText
                        weight="bold"
                        tabular
                        style={{ fontSize: 13, color: c.pos }}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.75}
                      >
                        +{formatMoney(outflow.debtCollectedMinor, { decimals: false, hidden })}
                      </AText>
                    </View>
                  ) : null}
                </View>
                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                  Toplam nakit çıkışı (Gider + Alım + Nakit borç):{' '}
                  {formatMoney(outflow.totalCashOutMinor, { decimals: false, hidden })}
                  {outflow.debtPaidPortfolioMinor > 0
                    ? ` · Portföyden ödenen (${formatMoney(outflow.debtPaidPortfolioMinor, { decimals: false, hidden })}) nakitten çift düşülmez`
                    : ''}
                </AText>
              </View>
            ) : null}
          </Panel>

          {/* Arama & Filtre */}
          <Field
            value={query}
            onChangeText={setQuery}
            placeholder="İşlem, alt kalem, borç veya hesap ara…"
            leftIcon={<Search size={16} color={c.muted} />}
          />

          <ChipRow scroll>
            {(
              [
                { key: 'all', label: 'Tümü' },
                { key: 'income', label: 'Gelir' },
                { key: 'expense', label: 'Gider' },
                { key: 'gold_debt', label: 'Borç & Altın' },
                { key: 'transfer', label: 'Transfer' },
                { key: 'attached', label: 'Belgeli' },
              ] as const
            ).map((f) => (
              <Chip key={f.key} label={f.label} active={filter === f.key} onPress={() => setFilter(f.key)} />
            ))}
          </ChipRow>

          {groups.length === 0 ? (
            <EmptyCard
              title={query || filter !== 'all' ? 'Eşleşen işlem yok' : 'Bu ay işlem yok'}
              text={
                query || filter !== 'all'
                  ? 'Arama veya filtre seçimini değiştirip tekrar dene.'
                  : 'Ortadaki + butonuyla gelir, gider veya altın işlemi ekleyebilirsin.'
              }
            >
              {!query && filter === 'all' ? <GoldButton label="Gider ekle" onPress={() => openAdd('expense')} /> : null}
            </EmptyCard>
          ) : (
            <>
              {groups.map(([day, list]) => (
                <View key={day} style={{ gap: SPACING.sm }}>
                  <AText weight="semibold" muted style={{ fontSize: 12, paddingHorizontal: 2 }}>
                    {dayLabelTR(day, today)}
                  </AText>
                  <Panel padding={4}>
                    {list.map((entry, i) => (
                      <View key={entry.id} style={{ paddingHorizontal: SPACING.md }}>
                        {i > 0 ? <Divider /> : null}
                        {entry.kind === 'tx' ? (
                          <Pressable
                            onPress={() => openTxDetail(entry.tx.id)}
                            style={({ pressed }) => ({ opacity: pressed ? 0.72 : 1 })}
                          >
                            <TxRow
                              tx={entry.tx}
                              categories={categories}
                              accounts={accounts}
                              today={today}
                              attachmentCount={docCountByTx.get(entry.tx.id) ?? 0}
                            />
                          </Pressable>
                        ) : entry.kind === 'lot' ? (
                          <Pressable
                            onPress={() =>
                              router.push({ pathname: '/varlik/[key]', params: { key: entry.lot.assetKey } })
                            }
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
                                {ASSETS[entry.lot.assetKey].name} · {entry.lot.side === 'buy' ? 'Alış' : 'Satış'}
                              </AText>
                              <AText weight="medium" muted numberOfLines={1} style={{ fontSize: 12 }}>
                                {formatQuantity(entry.lot.quantity)} {ASSETS[entry.lot.assetKey].unit}
                                {entry.lot.fundingAccountId
                                  ? ` · ${accounts.find((a) => a.id === entry.lot.fundingAccountId)?.name ?? 'Hesap'}`
                                  : ''}
                                {entry.lot.note ? ` · ${entry.lot.note}` : ''}
                              </AText>
                            </View>
                            <Money
                              minor={
                                entry.lot.side === 'buy'
                                  ? -lotTotalMinor(entry.lot)
                                  : lotTotalMinor(entry.lot)
                              }
                              tone={entry.lot.side === 'buy' ? 'neg' : 'pos'}
                              signed
                              weight="bold"
                              size={14}
                              decimals={false}
                            />
                          </Pressable>
                        ) : (
                          <Pressable
                            onPress={() => {
                              setKasaTabIntent('debts');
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
                                backgroundColor: entry.debt.direction === 'owe' ? c.negSoft : c.posSoft,
                              }}
                            >
                              <HandCoins
                                size={16}
                                color={entry.debt.direction === 'owe' ? c.neg : c.pos}
                              />
                            </View>
                            <View style={{ flex: 1, gap: 2 }}>
                              <AText weight="semibold" numberOfLines={1} style={{ fontSize: 14 }}>
                                {entry.debt.personName} · {entry.debt.direction === 'owe' ? 'Borç ödemesi' : 'Tahsilat'}
                              </AText>
                              <AText weight="medium" muted numberOfLines={1} style={{ fontSize: 12 }}>
                                {entry.debt.unit === 'TRY'
                                  ? 'TL'
                                  : `${formatQuantity(entry.payment.quantity)} ${ASSETS[entry.debt.unit].unit}`}
                                {entry.payment.paymentSource === 'portfolio'
                                  ? ' · Portföyden düşüldü'
                                  : entry.payment.fundingAccountId
                                    ? ` · ${accounts.find((a) => a.id === entry.payment.fundingAccountId)?.name ?? 'Hesap'}`
                                    : ''}
                                {entry.payment.note ? ` · ${entry.payment.note}` : ''}
                              </AText>
                            </View>
                            <Money
                              minor={
                                entry.debt.direction === 'owe'
                                  ? -entry.payment.totalPaidMinor
                                  : entry.payment.totalPaidMinor
                              }
                              tone={entry.debt.direction === 'owe' ? 'neg' : 'pos'}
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
              ))}
              {hasMore ? (
                <SecondaryButton
                  label={`Daha fazla göster (${monthEntries.length - visibleEntries.length} kalan)`}
                  small
                  onPress={() => setLimit((n) => n + PAGE_SIZE)}
                />
              ) : null}
            </>
          )}
        </>
      ) : (
        <RecurringList rules={recurring} today={today} />
      )}
    </Screen>
  );
}

function RecurringList({ rules, today }: { rules: Recurring[]; today: string }) {
  const c = useColors();
  const openAdd = useUi((s) => s.openAdd);
  const accounts = useAurum((s) => s.accounts);

  if (rules.length === 0) {
    return (
      <EmptyCard
        title="Tekrarlayan işlem yok"
        text="Maaş, kira, fatura ya da taksit ekle; vadesi gelince kendiliğinden hesaba işlenir."
      >
        <View style={{ gap: SPACING.sm }}>
          <GoldButton label="Maaş ekle" onPress={() => openAdd('income')} />
          <SecondaryButton label="Kira / taksit ekle" onPress={() => openAdd('expense')} />
        </View>
      </EmptyCard>
    );
  }

  return (
    <Panel padding={4}>
      {rules.map((r, i) => {
        const next = nextOccurrence(r, today);
        const acc = accounts.find((a) => a.id === r.accountId);
        return (
          <View key={r.id} style={{ paddingHorizontal: SPACING.md }}>
            {i > 0 ? <Divider /> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.md, paddingVertical: 12, opacity: r.active ? 1 : 0.5 }}>
              <TintIcon name={r.kind === 'income' ? 'Banknote' : 'Repeat'} colorKey={r.categoryId ?? r.kind} />
              <View style={{ flex: 1, gap: 2 }}>
                <AText weight="semibold" style={{ fontSize: 14 }} numberOfLines={1}>
                  {r.name}
                </AText>
                <AText weight="medium" muted style={{ fontSize: 12 }} numberOfLines={1}>
                  {r.frequency === 'monthly' ? `Her ayın ${r.dayOfMonth}'i` : r.frequency === 'weekly' ? 'Haftalık' : 'Yıllık'}
                  {r.installmentsTotal ? ` · ${r.installmentsTotal} taksit` : ''}
                  {next ? ` · sıradaki ${dayLabelTR(next, today)}` : r.active ? '' : ' · bitti'}
                  {acc ? ` · ${acc.name}` : ''}
                </AText>
              </View>
              <Money
                minor={r.kind === 'income' ? r.amountMinor : -r.amountMinor}
                tone="auto"
                signed={r.kind === 'income'}
                weight="bold"
                size={14}
                decimals={false}
              />
              <Switch
                value={r.active}
                onValueChange={() => aurumStore.getState().toggleRecurring(r.id)}
                trackColor={{ false: c.surface3, true: c.gold }}
                thumbColor="#FFFFFF"
              />
            </View>
            <Pressable
              onPress={() => aurumStore.getState().deleteRecurring(r.id)}
              style={{ alignSelf: 'flex-end', paddingBottom: 10 }}
            >
              <AText weight="medium" style={{ fontSize: 12, color: c.neg }}>
                Kuralı sil (geçmiş işlemler kalır)
              </AText>
            </Pressable>
          </View>
        );
      })}
    </Panel>
  );
}
