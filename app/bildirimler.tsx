import { useRouter } from 'expo-router';
import { AlertTriangle, Bell, BellRing, CalendarClock, CalendarDays, Target } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Money } from '@/components/ui/Money';
import { DetailPageHeader, HeaderActionPill } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { EmptyCard, GoldButton, SecondaryButton } from '@/components/ui/Parts';
import { Screen, SectionTitle } from '@/components/ui/Screen';
import { buildCalendarMonth, filterUpcomingAlerts } from '@/domain/calendar';
import { addDaysISO, addMonthsKey, dayLabelTR, monthKey } from '@/domain/dates';
import {
  buildGoalReminders,
  buildSampleTestNotification,
  buildScheduledNotificationPlan,
  formatCountdownTR,
} from '@/domain/reminders';
import { success, tap } from '@/lib/haptics';
import {
  getNotificationPermissionStatus,
  sendTestNotification,
  syncFinancialNotifications,
} from '@/lib/notifications';
import { DEFAULT_REMINDERS } from '@/store/createAurumStore';
import { useAurum } from '@/store/useAurum';
import { useDerived } from '@/store/useDerived';
import { useUi } from '@/store/useUi';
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
  const showToast = useUi((s) => s.showToast);
  const d = useDerived();

  const [permStatus, setPermStatus] = useState<'granted' | 'denied' | 'undetermined' | 'web'>('undetermined');
  const [notifInfo, setNotifInfo] = useState<string | null>(null);
  const [busyTest, setBusyTest] = useState(false);

  useEffect(() => {
    void getNotificationPermissionStatus().then(setPermStatus);
  }, []);

  const horizonEvents = useMemo(() => {
    const m1 = monthKey(d.today);
    const m2 = addMonthsKey(m1, 1);
    const data1 = buildCalendarMonth(m1, d.today, {
      recurring,
      accounts,
      balances: d.balances,
      debts,
      prices,
      transactions,
    });
    const combined = [...data1.events];
    const data2 = buildCalendarMonth(m2, d.today, {
      recurring,
      accounts,
      balances: d.balances,
      debts,
      prices,
      transactions,
    });
    combined.push(...data2.events);
    return combined;
  }, [d.today, d.balances, recurring, accounts, debts, prices, transactions]);

  const calendarAlerts = useMemo(
    () => filterUpcomingAlerts(horizonEvents, d.today, prefs),
    [horizonEvents, d.today, prefs],
  );

  const goalReminders = useMemo(() => {
    if (prefs.goalAlerts === false) return [];
    return buildGoalReminders(goals, d.today, { hidden });
  }, [goals, d.today, hidden, prefs.goalAlerts]);

  const scheduledPlan = useMemo(
    () =>
      buildScheduledNotificationPlan({
        today: d.today,
        prefs,
        calendarEvents: horizonEvents,
        goals,
        hidden,
      }),
    [d.today, prefs, horizonEvents, goals, hidden],
  );

  const testPreview = useMemo(
    () =>
      buildSampleTestNotification({
        today: d.today,
        calendarEvents: calendarAlerts,
        goals,
        hidden,
      }),
    [d.today, calendarAlerts, goals, hidden],
  );

  const handleTestNotification = async () => {
    tap();
    setBusyTest(true);
    try {
      const res = await sendTestNotification(3, testPreview);
      setNotifInfo(res.message);
      const nextPerm = await getNotificationPermissionStatus();
      setPermStatus(nextPerm);
      if (res.ok) {
        success();
        showToast('Test bildirimi 3 saniye içinde gönderilecek', 'info');
      } else {
        showToast(res.message, 'info');
      }
    } finally {
      setBusyTest(false);
    }
  };

  const handleSyncReminders = async () => {
    tap();
    const res = await syncFinancialNotifications(scheduledPlan, { requestPermission: true });
    const nextPerm = await getNotificationPermissionStatus();
    setPermStatus(nextPerm);
    if (!res.granted) {
      const msg =
        permStatus === 'web'
          ? `Mobilde ${scheduledPlan.length} hatırlatma (hedef, borç, kart, fatura) zamanlanmaya hazır.`
          : 'Bildirim izni gerekli.';
      setNotifInfo(msg);
      showToast(msg, 'info');
      return;
    }
    const msg = `${res.scheduled} yaklaşan hatırlatma telefona zamanlandı.`;
    setNotifInfo(msg);
    success();
    showToast(msg);
  };

  const spendHigh = d.cf.incomeMinor > 0 && d.cf.expenseMinor > d.cf.incomeMinor * 0.8;
  const hasAny = spendHigh || calendarAlerts.length > 0 || goalReminders.length > 0;
  const endWindowISO = addDaysISO(d.today, prefs.upcomingDays);
  const inWindowEvents = calendarAlerts.filter((e) => e.date <= endWindowISO || e.status === 'overdue');

  const permBadge =
    permStatus === 'granted'
      ? { label: 'Açık', bg: c.posSoft, fg: c.pos }
      : permStatus === 'denied'
        ? { label: 'Kapalı', bg: c.negSoft, fg: c.neg }
        : permStatus === 'web'
          ? { label: 'Tarayıcı', bg: c.surface2, fg: c.muted }
          : { label: 'İzin bekleniyor', bg: c.goldSoft, fg: c.gold };

  return (
    <Screen
      tabs={false}
      header={
        <DetailPageHeader
          title="Bildirimler"
          subtitle={`Önümüzdeki ${prefs.upcomingDays} gün · takvim, borç & hedef sayaçları`}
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
      {/* Yerel Telefon Bildirim Kontrolü */}
      <Panel padding={SPACING.base} gap={SPACING.md}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <BellRing size={16} color={c.gold} />
            <AText weight="bold" style={{ fontSize: 14 }}>
              Akıllı telefon bildirimleri
            </AText>
          </View>
          <View
            style={{
              paddingHorizontal: 9,
              paddingVertical: 3,
              borderRadius: RADIUS.pill,
              backgroundColor: permBadge.bg,
            }}
          >
            <AText weight="semibold" style={{ fontSize: 11, color: permBadge.fg }}>
              {permBadge.label}
            </AText>
          </View>
        </View>
        <AText weight="medium" muted style={{ fontSize: 12.5, lineHeight: 18 }}>
          Hedef geri sayımları, borç/alacak vadeleri, kredi kartı ve fatura hatırlatmaları ({scheduledPlan.length} planlı bildirim) cihazda otomatik güncellenir.
        </AText>
        <View style={{ gap: SPACING.sm }}>
          <GoldButton
            label="Test Bildirimi Gönder (3 sn)"
            variant="soft"
            small
            loading={busyTest}
            icon={<Bell size={15} color={c.gold} />}
            onPress={() => void handleTestNotification()}
          />
          <SecondaryButton
            label="Hatırlatmaları Planla & Güncelle"
            small
            icon={<CalendarClock size={15} color={c.text} />}
            onPress={() => void handleSyncReminders()}
          />
        </View>
        {notifInfo ? (
          <AText weight="medium" style={{ fontSize: 12, color: c.gold }}>
            {notifInfo}
          </AText>
        ) : null}
      </Panel>

      {!hasAny ? (
        <EmptyCard
          title="Her şey yolunda"
          text="Yaklaşan ödeme, kredi kartı vadesi, borç, hedef veya bütçe uyarısı olduğunda burada görünecek."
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

      {inWindowEvents.length > 0 ? (
        <View style={{ gap: SPACING.sm }}>
          <SectionTitle title={`Yaklaşan & vadesi gelenler (${inWindowEvents.length})`} />
          {inWindowEvents.map((ev) => {
            const countdown = formatCountdownTR(d.today, ev.date);
            const isOverdue = ev.status === 'overdue' || countdown.overdue;
            const badgeText = isOverdue ? 'Gecikti' : countdown.label;

            return (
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
                        color={ev.direction === 'in' ? c.pos : isOverdue ? c.warning : c.gold}
                      />
                      <View style={{ flex: 1, gap: 3 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <AText weight="semibold" style={{ fontSize: 14 }} numberOfLines={1}>
                            {ev.title}
                          </AText>
                          <View
                            style={{
                              paddingHorizontal: 7,
                              paddingVertical: 1.5,
                              borderRadius: RADIUS.pill,
                              backgroundColor: isOverdue ? c.warningSoft : c.goldSoft,
                            }}
                          >
                            <AText
                              weight="semibold"
                              style={{ fontSize: 10, color: isOverdue ? c.warning : c.gold }}
                            >
                              {badgeText}
                            </AText>
                          </View>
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
            );
          })}
        </View>
      ) : null}

      {goalReminders.length > 0 ? (
        <View style={{ gap: SPACING.sm }}>
          <SectionTitle title={`Hedef sayaçları (${goalReminders.length})`} />
          {goalReminders.map((item) => (
            <Pressable
              key={item.goal.id}
              onPress={() => router.push('/hedefler')}
              style={({ pressed }) => ({ opacity: pressed ? 0.78 : 1 })}
            >
              <Panel gap={6}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Target size={17} color={item.countdown.overdue ? c.warning : c.gold} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AText weight="semibold" style={{ fontSize: 14 }} numberOfLines={1}>
                      {item.headline}
                    </AText>
                    <AText weight="medium" muted style={{ fontSize: 12 }}>
                      {item.detail}
                    </AText>
                  </View>
                  <View
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                      borderRadius: RADIUS.pill,
                      backgroundColor: item.countdown.overdue ? c.warningSoft : c.goldSoft,
                    }}
                  >
                    <AText
                      weight="bold"
                      tabular
                      style={{ fontSize: 11, color: item.countdown.overdue ? c.warning : c.gold }}
                    >
                      %{Math.round(item.pct * 100)}
                    </AText>
                  </View>
                </View>
              </Panel>
            </Pressable>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}
