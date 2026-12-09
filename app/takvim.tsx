import { useRouter } from 'expo-router';
import {
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Chip, ChipRow } from '@/components/ui/Controls';
import { Money } from '@/components/ui/Money';
import { DetailPageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { EmptyCard, IconButton } from '@/components/ui/Parts';
import { Screen, SectionTitle } from '@/components/ui/Screen';
import { TintIcon } from '@/components/ui/TintIcon';
import {
  buildCalendarMonth,
  buildMonthGrid,
  type CalendarEvent,
  type CalendarEventKind,
} from '@/domain/calendar';
import { addMonthsKey, dayLabelTR, formatMonthTR, monthKey, todayISO } from '@/domain/dates';
import type { ISODate, ReminderPrefs } from '@/domain/types';
import { tap } from '@/lib/haptics';
import { DEFAULT_REMINDERS } from '@/store/createAurumStore';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useDerived } from '@/store/useDerived';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

type EventFilter = 'all' | 'out' | 'in' | 'card_debt';

const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'] as const;
const HORIZON_OPTIONS = [3, 7, 14] as const;

const KIND_ICON: Record<CalendarEventKind, string> = {
  salary: 'Banknote',
  rent: 'Home',
  card_due: 'CreditCard',
  installment: 'CalendarClock',
  subscription: 'Repeat',
  bill: 'Receipt',
  debt_owe: 'ArrowLeftRight',
  debt_owed: 'ArrowLeftRight',
};

export default function TakvimScreen() {
  const c = useColors();
  const router = useRouter();
  const today = todayISO();
  const currentMonth = monthKey(today);

  const recurring = useAurum((s) => s.recurring);
  const accounts = useAurum((s) => s.accounts);
  const debts = useAurum((s) => s.debts);
  const transactions = useAurum((s) => s.transactions);
  const prices = useAurum((s) => s.prices);
  const prefs: ReminderPrefs = useAurum((s) => s.profile.reminders ?? DEFAULT_REMINDERS);
  const d = useDerived();

  const [month, setMonth] = useState(currentMonth);
  const [selectedDay, setSelectedDay] = useState<ISODate | null>(null);
  const [filter, setFilter] = useState<EventFilter>('all');
  const [prefsOpen, setPrefsOpen] = useState(false);

  const cal = useMemo(
    () =>
      buildCalendarMonth(month, today, {
        recurring,
        accounts,
        balances: d.balances,
        debts,
        prices,
        transactions,
      }),
    [month, today, recurring, accounts, d.balances, debts, prices, transactions],
  );

  const weeks = useMemo(() => {
    const cells = buildMonthGrid(month);
    const rows: Array<Array<ISODate | null>> = [];
    for (let i = 0; i < cells.length; i += 7) {
      rows.push(cells.slice(i, i + 7));
    }
    return rows;
  }, [month]);

  const visibleEvents = useMemo(() => {
    return cal.events.filter((ev) => {
      if (selectedDay && ev.date !== selectedDay) return false;
      if (filter === 'out' && ev.direction !== 'out') return false;
      if (filter === 'in' && ev.direction !== 'in') return false;
      if (filter === 'card_debt' && ev.kind !== 'card_due' && ev.kind !== 'debt_owe' && ev.kind !== 'debt_owed') {
        return false;
      }
      return true;
    });
  }, [cal.events, selectedDay, filter]);

  const updatePrefs = (patch: Partial<ReminderPrefs>) => {
    aurumStore.getState().setProfile({ reminders: { ...prefs, ...patch } });
  };

  const handleOpenEvent = (ev: CalendarEvent) => {
    tap();
    if (ev.kind === 'card_due' && ev.accountId) {
      router.push({ pathname: '/hesap/[id]', params: { id: ev.accountId } });
    } else if (ev.kind === 'debt_owe' || ev.kind === 'debt_owed') {
      useUi.getState().setKasaTabIntent('debts');
      router.push('/kasa?tab=debts');
    } else {
      router.push('/islemler');
    }
  };

  return (
    <Screen
      tabs={false}
      header={
        <DetailPageHeader
          title="Finans Takvimi"
          subtitle={formatMonthTR(month)}
          statusBadge={cal.overdueCount > 0 ? `${cal.overdueCount} geciken` : undefined}
          right={
            <IconButton
              accessibilityLabel="Hatırlatma tercihleri"
              tone={prefsOpen ? 'gold' : 'default'}
              onPress={() => {
                tap();
                setPrefsOpen((v) => !v);
              }}
            >
              <SlidersHorizontal size={16} color={prefsOpen ? c.gold : c.text} />
            </IconButton>
          }
        />
      }
    >
      {/* Hatırlatma Tercihleri (Katlanabilir) */}
      {prefsOpen ? (
        <Panel padding={SPACING.base} gap={SPACING.md}>
          <SectionTitle title="Hatırlatma tercihleri" />
          <View style={{ gap: 6 }}>
            <AText weight="medium" muted style={{ fontSize: 12 }}>
              Bildirim penceresi
            </AText>
            <ChipRow>
              {HORIZON_OPTIONS.map((days) => (
                <Chip
                  key={days}
                  label={`${days} gün kala`}
                  active={prefs.upcomingDays === days}
                  onPress={() => updatePrefs({ upcomingDays: days })}
                />
              ))}
            </ChipRow>
          </View>
          <View style={{ height: 1, backgroundColor: c.border }} />
          {(
            [
              { key: 'salaryAlerts', label: 'Maaş & gelir hatırlatmaları' },
              { key: 'billAlerts', label: 'Kira, fatura, abonelik & taksit' },
              { key: 'cardAlerts', label: 'Kredi kartı son ödeme günü' },
              { key: 'debtAlerts', label: 'Borç ödeme & tahsilat vadeleri' },
              { key: 'goalAlerts', label: 'Hedef süre & birikim hatırlatmaları' },
            ] as const
          ).map((row) => (
            <View
              key={row.key}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}
            >
              <AText weight="medium" style={{ fontSize: 13.5, flex: 1 }}>
                {row.label}
              </AText>
              <Switch
                value={prefs[row.key] !== false}
                onValueChange={(val) => updatePrefs({ [row.key]: val })}
                trackColor={{ false: c.surface3, true: c.gold }}
                thumbColor="#FFFFFF"
              />
            </View>
          ))}
        </Panel>
      ) : null}

      {/* Birleşik Ay Özeti & 7 Sütunlu Etkileşimli Takvim */}
      <Panel padding={SPACING.base} gap={SPACING.md}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <IconButton
              accessibilityLabel="Önceki ay"
              size={30}
              onPress={() => {
                setSelectedDay(null);
                setMonth((m) => addMonthsKey(m, -1));
              }}
            >
              <ChevronLeft size={15} color={c.text} />
            </IconButton>
            <AText weight="bold" style={{ fontSize: 15, minWidth: 108, textAlign: 'center' }}>
              {formatMonthTR(month)}
            </AText>
            <IconButton
              accessibilityLabel="Sonraki ay"
              size={30}
              onPress={() => {
                setSelectedDay(null);
                setMonth((m) => addMonthsKey(m, 1));
              }}
            >
              <ChevronRight size={15} color={c.text} />
            </IconButton>
          </View>
          {month !== currentMonth || selectedDay !== null ? (
            <Pressable
              onPress={() => {
                setMonth(currentMonth);
                setSelectedDay(null);
              }}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: RADIUS.pill,
                backgroundColor: c.goldSoft,
                borderWidth: 1,
                borderColor: c.goldBorder,
              }}
            >
              <AText weight="semibold" style={{ fontSize: 11.5, color: c.gold }}>
                Bugün
              </AText>
            </Pressable>
          ) : null}
        </View>

        <View style={{ flexDirection: 'row' }}>
          <View style={{ flex: 1, gap: 2, paddingRight: SPACING.sm }}>
            <AText weight="medium" muted style={{ fontSize: 11 }}>
              Beklenen giriş
            </AText>
            <Money minor={cal.totalInflowMinor} tone="pos" weight="bold" size={14} decimals={false} />
          </View>
          <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
          <View style={{ flex: 1, gap: 2, paddingHorizontal: SPACING.md }}>
            <AText weight="medium" muted style={{ fontSize: 11 }}>
              Planlı ödeme
            </AText>
            <Money minor={-cal.totalOutflowMinor} tone="neg" weight="bold" size={14} decimals={false} />
          </View>
          <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
          <View style={{ flex: 1, gap: 2, paddingLeft: SPACING.md }}>
            <AText weight="medium" muted style={{ fontSize: 11 }}>
              Net
            </AText>
            <Money minor={cal.netMinor} tone="auto" signed weight="bold" size={14} decimals={false} />
          </View>
        </View>

        <View style={{ height: 1, backgroundColor: c.border }} />

        {/* Hafta Günleri */}
        <View style={{ flexDirection: 'row' }}>
          {WEEKDAYS.map((w) => (
            <View key={w} style={{ flex: 1, alignItems: 'center', paddingVertical: 2 }}>
              <AText weight="semibold" muted style={{ fontSize: 10.5 }}>
                {w}
              </AText>
            </View>
          ))}
        </View>

        {/* Gün Hücreleri */}
        <View style={{ gap: 4 }}>
          {weeks.map((week, wIdx) => (
            <View key={wIdx} style={{ flexDirection: 'row', gap: 2 }}>
              {week.map((iso, dIdx) => {
                if (!iso) {
                  return <View key={`empty-${wIdx}-${dIdx}`} style={{ flex: 1, height: 42 }} />;
                }
                const dayNum = Number(iso.slice(8, 10));
                const dayEvents = cal.byDate[iso] ?? [];
                const isToday = iso === today;
                const isSelected = iso === selectedDay;
                const hasOverdue = dayEvents.some((e) => e.status === 'overdue');
                const hasOut = dayEvents.some((e) => e.direction === 'out' && e.status !== 'overdue');
                const hasIn = dayEvents.some((e) => e.direction === 'in');

                return (
                  <Pressable
                    key={iso}
                    accessibilityLabel={`${dayLabelTR(iso, today)} takvim günü`}
                    onPress={() => {
                      tap();
                      setSelectedDay((cur) => (cur === iso ? null : iso));
                    }}
                    style={({ pressed }) => ({
                      flex: 1,
                      height: 42,
                      borderRadius: RADIUS.sm,
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 3,
                      backgroundColor: isSelected ? c.goldSoft : isToday ? c.surface2 : 'transparent',
                      borderWidth: isSelected || isToday ? 1 : 0,
                      borderColor: isSelected ? c.goldBorder : c.borderStrong,
                      opacity: pressed ? 0.72 : 1,
                    })}
                  >
                    <AText
                      weight={isSelected || isToday ? 'bold' : 'medium'}
                      tabular
                      style={{
                        fontSize: 13,
                        color: isSelected ? c.gold : dayEvents.length > 0 ? c.text : c.muted,
                      }}
                    >
                      {dayNum}
                    </AText>
                    <View style={{ flexDirection: 'row', gap: 3, height: 5, alignItems: 'center' }}>
                      {hasOverdue ? (
                        <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c.warning }} />
                      ) : null}
                      {hasOut ? (
                        <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c.neg }} />
                      ) : null}
                      {hasIn ? (
                        <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c.pos }} />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </Panel>

      {/* Kategori Filtreleri & Olay Listesi */}
      <View style={{ gap: SPACING.sm }}>
        <SectionTitle
          title={
            selectedDay
              ? `${dayLabelTR(selectedDay, today)} (${visibleEvents.length})`
              : `Ay planı (${visibleEvents.length})`
          }
          right={
            selectedDay ? (
              <Pressable onPress={() => setSelectedDay(null)}>
                <AText weight="semibold" style={{ fontSize: 12, color: c.gold }}>
                  Tüm ayı göster
                </AText>
              </Pressable>
            ) : null
          }
        />

        <ChipRow scroll>
          {(
            [
              { key: 'all', label: 'Tümü' },
              { key: 'out', label: 'Ödemeler' },
              { key: 'in', label: 'Gelir / Tahsilat' },
              { key: 'card_debt', label: 'Kart & Borç' },
            ] as const
          ).map((f) => (
            <Chip key={f.key} label={f.label} active={filter === f.key} onPress={() => setFilter(f.key)} />
          ))}
        </ChipRow>

        {visibleEvents.length === 0 ? (
          <EmptyCard
            title="Planlı kayıt bulunmuyor"
            text={
              selectedDay
                ? 'Seçilen gün için planlanmış maaş, taksit, kart ödemesi veya borç vadesi yok.'
                : 'Tekrarlayan ödeme, kredi kartı son ödeme günü veya vadeli borç eklediğinde burada listelenir.'
            }
          />
        ) : (
          <Panel padding={4}>
            {visibleEvents.map((ev, idx) => {
              const isOverdue = ev.status === 'overdue';
              const isToday = ev.status === 'today';
              const isDone = ev.status === 'done';
              const toneColor = ev.direction === 'in' ? c.pos : isOverdue ? c.warning : c.gold;

              return (
                <View key={ev.id} style={{ paddingHorizontal: SPACING.md }}>
                  {idx > 0 ? <View style={{ height: 1, backgroundColor: c.border }} /> : null}
                  <Pressable
                    onPress={() => handleOpenEvent(ev)}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: SPACING.md,
                      paddingVertical: 12,
                      opacity: pressed ? 0.74 : isDone ? 0.65 : 1,
                    })}
                  >
                    <TintIcon name={KIND_ICON[ev.kind]} color={toneColor} box={38} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <AText weight="semibold" style={{ fontSize: 14 }} numberOfLines={1}>
                          {ev.title}
                        </AText>
                        {isOverdue ? (
                          <View
                            style={{
                              paddingHorizontal: 7,
                              paddingVertical: 1.5,
                              borderRadius: RADIUS.pill,
                              backgroundColor: c.warningSoft,
                            }}
                          >
                            <AText weight="semibold" style={{ fontSize: 10, color: c.warning }}>
                              Gecikti
                            </AText>
                          </View>
                        ) : isToday ? (
                          <View
                            style={{
                              paddingHorizontal: 7,
                              paddingVertical: 1.5,
                              borderRadius: RADIUS.pill,
                              backgroundColor: c.goldSoft,
                            }}
                          >
                            <AText weight="semibold" style={{ fontSize: 10, color: c.gold }}>
                              Bugün
                            </AText>
                          </View>
                        ) : null}
                      </View>
                      <AText weight="medium" muted style={{ fontSize: 12 }} numberOfLines={1}>
                        {dayLabelTR(ev.date, today)} · {ev.subtitle}
                      </AText>
                    </View>
                    <Money
                      minor={ev.direction === 'in' ? ev.amountMinor : -ev.amountMinor}
                      signed={ev.direction === 'in'}
                      tone="auto"
                      weight="bold"
                      size={14}
                      decimals={false}
                    />
                  </Pressable>
                </View>
              );
            })}
          </Panel>
        )}
      </View>
    </Screen>
  );
}
