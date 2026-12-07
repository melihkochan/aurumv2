import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react-native';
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
import { monthlyCashflow, nextOccurrence } from '@/domain/engine';
import type { Recurring, Transaction } from '@/domain/types';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { SPACING } from '@/theme/spacing';

type View_ = 'list' | 'recurring';
type FilterKind = 'all' | 'income' | 'expense' | 'transfer' | 'attached';
const PAGE_SIZE = 25;

export default function IslemlerScreen() {
  const c = useColors();
  const today = todayISO();
  const [view, setView] = useState<View_>('list');
  const [month, setMonth] = useState(monthKey(today));
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterKind>('all');
  const [limit, setLimit] = useState(PAGE_SIZE);

  const transactions = useAurum((s) => s.transactions);
  const categories = useAurum((s) => s.categories);
  const accounts = useAurum((s) => s.accounts);
  const recurring = useAurum((s) => s.recurring);
  const documents = useAurum((s) => s.documents);
  const openAdd = useUi((s) => s.openAdd);
  const openTxDetail = useUi((s) => s.openTxDetail);

  const docCountByTx = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of documents) {
      if (d.transactionId) map.set(d.transactionId, (map.get(d.transactionId) ?? 0) + 1);
    }
    return map;
  }, [documents]);

  const monthTxs = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    return transactions
      .filter((t) => {
        if (monthKey(t.occurredOn) !== month) return false;
        if (filter === 'income' && t.kind !== 'income') return false;
        if (filter === 'expense' && t.kind !== 'expense') return false;
        if (filter === 'transfer' && t.kind !== 'transfer') return false;
        if (filter === 'attached' && (docCountByTx.get(t.id) ?? 0) === 0) return false;
        if (!q) return true;
        const cat = categories.find((x) => x.id === t.categoryId)?.name ?? '';
        const acc = accounts.find((a) => a.id === t.accountId)?.name ?? '';
        return (
          (t.note ?? '').toLocaleLowerCase('tr-TR').includes(q) ||
          cat.toLocaleLowerCase('tr-TR').includes(q) ||
          acc.toLocaleLowerCase('tr-TR').includes(q)
        );
      })
      .sort((a, b) =>
        a.occurredOn === b.occurredOn ? b.createdAt.localeCompare(a.createdAt) : b.occurredOn.localeCompare(a.occurredOn),
      );
  }, [transactions, month, query, filter, categories, accounts, docCountByTx]);

  const cf = useMemo(() => monthlyCashflow(transactions, month), [transactions, month]);

  const visibleTxs = monthTxs.slice(0, limit);
  const hasMore = monthTxs.length > limit;

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const t of visibleTxs) map.set(t.occurredOn, [...(map.get(t.occurredOn) ?? []), t]);
    return [...map.entries()];
  }, [visibleTxs]);

  const isCurrent = month === monthKey(today);

  return (
    <Screen
      header={
        <MainSectionHeader
          title="İşlemler"
          subtitle={
            view === 'list'
              ? `${formatMonthTR(month)} · ${monthTxs.length} kayıt`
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
          </Panel>

          {/* Arama & Filtre */}
          <Field
            value={query}
            onChangeText={setQuery}
            placeholder="İşlem, kategori veya hesap ara…"
            leftIcon={<Search size={16} color={c.muted} />}
          />

          <ChipRow scroll>
            {(
              [
                { key: 'all', label: 'Tümü' },
                { key: 'income', label: 'Gelir' },
                { key: 'expense', label: 'Gider' },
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
                    {list.map((t, i) => (
                      <View key={t.id} style={{ paddingHorizontal: SPACING.md }}>
                        {i > 0 ? <Divider /> : null}
                        <Pressable
                          onPress={() => openTxDetail(t.id)}
                          style={({ pressed }) => ({ opacity: pressed ? 0.72 : 1 })}
                        >
                          <TxRow
                            tx={t}
                            categories={categories}
                            accounts={accounts}
                            today={today}
                            attachmentCount={docCountByTx.get(t.id) ?? 0}
                          />
                        </Pressable>
                      </View>
                    ))}
                  </Panel>
                </View>
              ))}
              {hasMore ? (
                <SecondaryButton
                  label={`Daha fazla göster (${monthTxs.length - visibleTxs.length} kalan)`}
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
