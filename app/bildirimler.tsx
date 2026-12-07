import { AlertTriangle, Bell, CalendarClock, Target } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Money } from '@/components/ui/Money';
import { DetailPageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { EmptyCard } from '@/components/ui/Parts';
import { Screen, SectionTitle } from '@/components/ui/Screen';
import { dayLabelTR } from '@/domain/dates';
import { goalProgress } from '@/domain/engine';
import { formatMoney } from '@/domain/money';
import { useAurum } from '@/store/useAurum';
import { useDerived } from '@/store/useDerived';
import { useColors } from '@/theme/colors';
import { SPACING } from '@/theme/spacing';

export default function BildirimlerScreen() {
  const c = useColors();
  const goals = useAurum((s) => s.goals);
  const hidden = useAurum((s) => s.profile.hideBalances);
  const d = useDerived();

  const spendHigh = d.cf.incomeMinor > 0 && d.cf.expenseMinor > d.cf.incomeMinor * 0.8;
  const goalAlerts = goals
    .map((g) => ({ goal: g, progress: goalProgress(g, d.today) }))
    .filter((x) => !x.progress.done && x.progress.monthlyNeededMinor);

  const hasAny = spendHigh || d.upcoming.length > 0 || goalAlerts.length > 0;

  return (
    <Screen
      tabs={false}
      header={
        <DetailPageHeader
          title="Bildirimler"
          subtitle="Yaklaşan ödemeler, bütçe ve hedef uyarıları"
        />
      }
    >
      {!hasAny ? (
        <EmptyCard
          title="Her şey yolunda"
          text="Yaklaşan düzenli ödeme ya da bütçe uyarısı olduğunda burada görünecek."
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

      {d.upcoming.length > 0 ? (
        <View style={{ gap: SPACING.sm }}>
          <SectionTitle title={`Yaklaşan ödemeler & gelirler (${d.upcoming.length})`} />
          {d.upcoming.map((u) => (
            <Panel key={`${u.rule.id}-${u.date}`} gap={6}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <CalendarClock size={17} color={u.rule.kind === 'income' ? c.pos : c.gold} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AText weight="semibold" style={{ fontSize: 14 }} numberOfLines={1}>
                      {u.rule.name}
                    </AText>
                    <AText weight="medium" muted style={{ fontSize: 12 }}>
                      {dayLabelTR(u.date, d.today)}
                      {u.installmentLabel ? ` · ${u.installmentLabel} taksit` : ''}
                    </AText>
                  </View>
                </View>
                <Money
                  minor={u.rule.kind === 'income' ? u.rule.amountMinor : -u.rule.amountMinor}
                  tone="auto"
                  signed={u.rule.kind === 'income'}
                  weight="bold"
                  size={14.5}
                />
              </View>
            </Panel>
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
