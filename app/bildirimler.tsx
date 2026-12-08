import { useRouter } from 'expo-router';
import { AlertTriangle, Bell, CalendarClock, CalendarDays, Target } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Money } from '@/components/ui/Money';
import { DetailPageHeader, HeaderActionPill } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { EmptyCard } from '@/components/ui/Parts';
import { Screen, SectionTitle } from '@/components/ui/Screen';
import { buildCalendarMonth, filterUpcomingAlerts } from '@/domain/calendar';
import { addDaysISO, addMonthsKey, dayLabelTR, monthKey } from '@/domain/dates';
import { goalProgress } from '@/domain/engine';
import { formatMoney } from '@/domain/money';
import { DEFAULT_REMINDERS } from '@/store/createAurumStore';
import { useAurum } from '@/store/useAurum';
import { useDerived } from '@/store/useDerived';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

export default function BildirimlerScreen() {
  const c = useColors();
  const router = useRouter();
  const goals = useAurum((s) => s.goals);
  const recurring = useAurum((s) => s.recurring);
  const accounts = useAurum((s) => s.accounts);
  const debts = useAurum((s) => s.debts);
  const transactions = useAurum((s) => s.transactions);
  const prices = useAurum((s) => s.prices);
  const hidden = useAurum((s) => s.profile.hideBalances);
  const prefs = useAurum((s) => s.profile.reminders ?? DEFAULT_REMINDERS);
  const d = useDerived();

  const calendarAlerts = useMemo(() => {
    const m1 = monthKey(d.today);
    const m2 = monthKey(addDaysISO(d.today, prefs.upcomingDays));
    const data1 = buildCalendarMonth(m1, d.today, {
      recurring,
      accounts,
      balances: d.balances,
      debts,
      prices,
      transactions,
    });
    const combined = [...data1.events];
    if (m2 !== m1 && m2 === addMonthsKey(m1, 1)) {
      const data2 = buildCalendarMonth(m2, d.today, {
        recurring,
        accounts,
        balances: d.balances,
        debts,
        prices,
        transactions,
      });
      combined.push(...data2.events);
    }
    return filterUpcomingAlerts(combined, d.today, prefs);
  }, [d.today, d.balances, recurring, accounts, debts, prices, transactions, prefs]);

  const spendHigh = d.cf.incomeMinor > 0 && d.cf.expenseMinor > d.cf.incomeMinor * 0.8;
  const goalAlerts = goals
    .map((g) => ({ goal: g, progress: goalProgress(g, d.today) }))
    .filter((x) => !x.progress.done && x.progress.monthlyNeededMinor);

  const hasAny = spendHigh || calendarAlerts.length > 0 || goalAlerts.length > 0;

  return (
    <Screen
      tabs={false}
      header={
        <DetailPageHeader
          title="Bildirimler"
          subtitle={`Önümüzdeki ${prefs.upcomingDays} gün · takvim & bütçe uyarıları`}
          right={
            <HeaderActionPill
              label="Takvim"
              icon={<CalendarDays size={14} color={c.gold} strokeWidth={2} />}
              onPress={() => router.push('/takvim')}
              accessibilityLabel="Finans takvimini aç"
            />
          }
        />
      }
    >
      {!hasAny ? (
        <EmptyCard
          title="Her şey yolunda"
          text="Yaklaşan ödeme, kredi kartı vadesi, borç ya da bütçe uyarısı olduğunda burada görünecek."
        />
      ) : null}

      {spendHigh ? (
        <Panel gap={8} style={{ borderColor: c.neg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={16} color={c.neg} />
            <AText weight="bold" style={{ fontSize: 14, color: c.neg }}>
              Harcama hızı uyarısı
            </AText>
          </View>
          <AText weight="medium" style={{ fontSize: 13, lineHeight: 19 }}>
            Bu ayki giderin gelirinin %{Math.round((d.cf.expenseMinor / d.cf.incomeMinor) * 100)} seviyesine ulaştı.
          </AText>
        </Panel>
      ) : null}

      {calendarAlerts.length > 0 ? (
        <View style={{ gap: SPACING.sm }}>
          <SectionTitle title={`Yaklaşan & vadesi gelenler (${calendarAlerts.length})`} />
          {calendarAlerts.map((ev) => (
            <Pressable
              key={ev.id}
              onPress={() => {
                if (ev.kind === 'card_due' && ev.accountId) {
                  router.push({ pathname: '/hesap/[id]', params: { id: ev.accountId } });
                } else if (ev.kind === 'debt_owe' || ev.kind === 'debt_owed') {
                  router.push('/kasa?tab=debts');
                } else {
                  router.push('/takvim');
                }
              }}
              style={({ pressed }) => ({ opacity: pressed ? 0.78 : 1 })}
            >
              <Panel gap={6}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                    <CalendarClock
                      size={17}
                      color={ev.direction === 'in' ? c.pos : ev.status === 'overdue' ? c.warning : c.gold}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <AText weight="semibold" style={{ fontSize: 14 }} numberOfLines={1}>
                          {ev.title}
                        </AText>
                        {ev.status === 'overdue' ? (
                          <View
                            style={{
                              paddingHorizontal: 6,
                              paddingVertical: 1,
                              borderRadius: RADIUS.pill,
                              backgroundColor: c.warningSoft,
                            }}
                          >
                            <AText weight="semibold" style={{ fontSize: 10, color: c.warning }}>
                              Gecikti
                            </AText>
                          </View>
                        ) : null}
                      </View>
                      <AText weight="medium" muted style={{ fontSize: 12 }} numberOfLines={1}>
                        {dayLabelTR(ev.date, d.today)} · {ev.subtitle}
                      </AText>
                    </View>
                  </View>
                  <Money
                    minor={ev.direction === 'in' ? ev.amountMinor : -ev.amountMinor}
                    tone="auto"
                    signed={ev.direction === 'in'}
                    weight="bold"
                    size={14.5}
                    decimals={false}
                  />
                </View>
              </Panel>
            </Pressable>
          ))}
        </View>
      ) : null}

      {goalAlerts.length > 0 ? (
        <View style={{ gap: SPACING.sm }}>
          <SectionTitle title="Hedef hatırlatmaları" />
          {goalAlerts.map(({ goal, progress }) => (
            <Panel key={goal.id} gap={6}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Target size={17} color={c.gold} />
                <View style={{ flex: 1, gap: 2 }}>
                  <AText weight="semibold" style={{ fontSize: 14 }} numberOfLines={1}>
                    {goal.title}
                  </AText>
                  <AText weight="medium" muted style={{ fontSize: 12 }}>
                    {progress.monthsLeft} ay kaldı · ayda{' '}
                    {formatMoney(progress.monthlyNeededMinor ?? 0, { decimals: false, hidden })} önerilir
                  </AText>
                </View>
                <Bell size={15} color={c.muted} />
              </View>
            </Panel>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}
