import { useRouter } from 'expo-router';
import { AlertTriangle, BellRing, CalendarClock, CalendarDays, CheckCheck, Plus, Target, Trash2, TrendingUp } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Chip, ChipRow } from '@/components/ui/Controls';
import { Money } from '@/components/ui/Money';
import { DetailPageHeader, HeaderActionPill } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { EmptyCard, GoldButton } from '@/components/ui/Parts';
import { Screen, SectionTitle } from '@/components/ui/Screen';
import { buildCalendarMonth, filterUpcomingAlerts } from '@/domain/calendar';
import { addDaysISO, addMonthsKey, dayLabelTR, monthKey } from '@/domain/dates';
import { ASSETS, ASSET_ORDER } from '@/domain/market';
import { formatMoney, parseAmountToMinor } from '@/domain/money';
import type { NotificationEvent, PriceAlert, PriceAlertDirection } from '@/domain/priceAlerts';
import {
  buildGoalReminders,
  buildScheduledNotificationPlan,
  formatCountdownTR,
} from '@/domain/reminders';
import type { AssetKey } from '@/domain/types';
import { success, tap } from '@/lib/haptics';
import {
  getNotificationPermissionStatus,
  syncFinancialNotifications,
} from '@/lib/notifications';
import {
  createPriceAlert,
  deletePriceAlert,
  fetchNotificationEvents,
  fetchPriceAlerts,
  markAllNotificationsRead,
  togglePriceAlert,
} from '@/lib/pushNotifications';
import { useAuth } from '@/store/useAuth';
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
  const auth = useAuth();
  const showToast = useUi((s) => s.showToast);
  const d = useDerived();

  const [permStatus, setPermStatus] = useState<'granted' | 'denied' | 'undetermined' | 'web'>('undetermined');
  const [liveEvents, setLiveEvents] = useState<NotificationEvent[]>([]);
  const [priceAlerts, setPriceAlerts] = useState<PriceAlert[]>([]);
  const [alertsSupported, setAlertsSupported] = useState(true);
  const [alertFormOpen, setAlertFormOpen] = useState(false);
  const [alertAsset, setAlertAsset] = useState<AssetKey>('quarterGold');
  const [alertDir, setAlertDir] = useState<PriceAlertDirection>('below');
  const [alertPriceInput, setAlertPriceInput] = useState('');

  const loadLiveHub = useCallback(async () => {
    if (!auth.user) return;
    const [evRes, alRes] = await Promise.all([
      fetchNotificationEvents(auth.user.id),
      fetchPriceAlerts(auth.user.id),
    ]);
    setAlertsSupported(evRes.supported && alRes.supported);
    setLiveEvents(evRes.events);
    setPriceAlerts(alRes.alerts);
  }, [auth.user]);

  useEffect(() => {
    void getNotificationPermissionStatus().then(setPermStatus);
    void loadLiveHub();
  }, [loadLiveHub]);

  const handleAddPriceAlert = async () => {
    if (!auth.user) {
      showToast('Fiyat alarmı kurmak için buluta giriş yap.', 'error');
      return;
    }
    const targetMinor = parseAmountToMinor(alertPriceInput);
    if (targetMinor <= 0) {
      showToast('Geçerli bir hedef fiyat (TL) gir.', 'error');
      return;
    }
    try {
      await createPriceAlert(auth.user.id, {
        assetKey: alertAsset,
        direction: alertDir,
        targetPriceMinor: targetMinor,
      });
      setAlertPriceInput('');
      setAlertFormOpen(false);
      success();
      showToast('Fiyat alarmı kaydedildi.');
      await loadLiveHub();
    } catch (ex) {
      showToast(ex instanceof Error ? ex.message : 'Alarm kaydedilemedi.', 'error');
    }
  };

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

  const handleSyncReminders = async () => {
    tap();
    const res = await syncFinancialNotifications(scheduledPlan, { requestPermission: true });
    const nextPerm = await getNotificationPermissionStatus();
    setPermStatus(nextPerm);
    if (!res.granted) {
      const msg =
        permStatus === 'web'
          ? `Mobilde ${scheduledPlan.length} hatırlatma otomatik zamanlanmaya hazır.`
          : 'Bildirim izni gerekli.';
      showToast(msg, 'info');
      return;
    }
    success();
    showToast(`${res.scheduled} yaklaşan hatırlatma zamanlandı`);
  };

  const spendHigh = d.cf.incomeMinor > 0 && d.cf.expenseMinor > d.cf.incomeMinor * 0.8;
  const hasAny = spendHigh || calendarAlerts.length > 0 || goalReminders.length > 0;
  const endWindowISO = addDaysISO(d.today, prefs.upcomingDays);
  const inWindowEvents = calendarAlerts.filter((e) => e.date <= endWindowISO || e.status === 'overdue');

  const permLabel =
    permStatus === 'granted'
      ? 'Açık'
      : permStatus === 'denied'
        ? 'Kapalı'
        : permStatus === 'web'
          ? 'Web Önizleme'
          : 'İzin Bekliyor';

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
      {/* İnce Bildirim Durum Çubuğu */}
      <Panel elevated padding={12}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
            <BellRing size={17} color={permStatus === 'granted' ? c.pos : c.gold} />
            <View style={{ flex: 1, gap: 1 }}>
              <AText weight="semibold" style={{ fontSize: 13.5 }} numberOfLines={1}>
                Telefon bildirimleri · {permLabel}
              </AText>
              <AText weight="medium" muted style={{ fontSize: 11.5 }} numberOfLines={1}>
                {permStatus === 'granted'
                  ? `${scheduledPlan.length} hatırlatma otomatik zamanlandı`
                  : `${scheduledPlan.length} hatırlatma hazır · Cihazda aç`}
              </AText>
            </View>
          </View>
          <Pressable
            onPress={() => void handleSyncReminders()}
            style={({ pressed }) => ({
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: RADIUS.pill,
              backgroundColor: c.goldSoft,
              borderWidth: 1,
              borderColor: c.goldBorder,
              opacity: pressed ? 0.76 : 1,
            })}
          >
            <AText weight="bold" style={{ fontSize: 12, color: c.gold }}>
              {permStatus === 'granted' ? 'Güncelle' : 'Aç'}
            </AText>
          </Pressable>
        </View>
      </Panel>

      {!hasAny && liveEvents.length === 0 && priceAlerts.length === 0 ? (
        <EmptyCard
          title="Her şey yolunda"
          text="Yaklaşan ödeme, kredi kartı vadesi, borç, hedef veya bütçe uyarısı olduğunda burada görünecek."
        />
      ) : null}

      {/* Altın & Döviz Fiyat Alarmları */}
      {auth.user && alertsSupported ? (
        <View style={{ gap: SPACING.sm }}>
          <SectionTitle
            title={`Altın & Döviz Fiyat Alarmları (${priceAlerts.length})`}
            right={
              <Pressable
                onPress={() => {
                  tap();
                  setAlertFormOpen((v) => !v);
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
                <Plus size={14} color={c.gold} />
                <AText weight="bold" style={{ fontSize: 12.5, color: c.gold }}>
                  {alertFormOpen ? 'Kapat' : 'Alarm Ekle'}
                </AText>
              </Pressable>
            }
          />
          {alertFormOpen ? (
            <Panel padding={SPACING.base} gap={SPACING.sm}>
              <ChipRow scroll>
                {ASSET_ORDER.map((ak) => (
                  <Chip
                    key={ak}
                    label={ASSETS[ak].short}
                    active={alertAsset === ak}
                    onPress={() => setAlertAsset(ak)}
                  />
                ))}
              </ChipRow>
              <ChipRow>
                <Chip
                  label="Altına Düşünce"
                  active={alertDir === 'below'}
                  onPress={() => setAlertDir('below')}
                />
                <Chip
                  label="Üstüne Çıkınca"
                  active={alertDir === 'above'}
                  onPress={() => setAlertDir('above')}
                />
              </ChipRow>
              <TextInput
                value={alertPriceInput}
                onChangeText={(t) => setAlertPriceInput(t.replace(/[^0-9.,]/g, ''))}
                keyboardType="decimal-pad"
                placeholder={`Hedef fiyat TL (şu an: ${formatMoney(prices[alertAsset] ?? 0, { decimals: false })})`}
                placeholderTextColor={c.muted}
                style={{
                  backgroundColor: c.surface2,
                  color: c.text,
                  borderRadius: RADIUS.md,
                  borderWidth: 1,
                  borderColor: c.border,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  fontSize: 14,
                }}
              />
              <GoldButton label="Fiyat Alarmı Kur" onPress={() => void handleAddPriceAlert()} />
            </Panel>
          ) : null}

          {priceAlerts.map((al) => (
            <Panel key={al.id} padding={12}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <TrendingUp size={16} color={al.active ? c.gold : c.muted} />
                  <View style={{ flex: 1 }}>
                    <AText weight="semibold" style={{ fontSize: 13.5 }}>
                      {ASSETS[al.assetKey]?.name ?? al.assetKey} ·{' '}
                      {al.direction === 'above' ? 'Üstü' : 'Altı'}
                    </AText>
                    <AText muted style={{ fontSize: 11.5 }}>
                      Hedef: {formatMoney(al.targetPriceMinor, { decimals: false })}
                      {al.triggeredAt ? ' · Tetiklendi ✓' : al.active ? ' · Takipte' : ' · Duraklatıldı'}
                    </AText>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Switch
                    value={al.active}
                    onValueChange={(next) => {
                      if (!auth.user) return;
                      void togglePriceAlert(auth.user.id, al.id, next).then(loadLiveHub);
                    }}
                    trackColor={{ false: c.surface3, true: c.gold }}
                    thumbColor="#FFFFFF"
                  />
                  <Pressable
                    onPress={() => {
                      if (!auth.user) return;
                      void deletePriceAlert(auth.user.id, al.id).then(loadLiveHub);
                    }}
                    style={{ padding: 6 }}
                  >
                    <Trash2 size={14} color={c.neg} />
                  </Pressable>
                </View>
              </View>
            </Panel>
          ))}
        </View>
      ) : null}

      {/* Canlı Bildirim Akışı */}
      {liveEvents.length > 0 ? (
        <View style={{ gap: SPACING.sm }}>
          <SectionTitle
            title={`Canlı Bildirim Akışı (${liveEvents.filter((e) => !e.readAt).length} yeni)`}
            right={
              <Pressable
                onPress={() => {
                  if (!auth.user) return;
                  void markAllNotificationsRead(auth.user.id).then(loadLiveHub);
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
                <CheckCheck size={14} color={c.gold} />
                <AText weight="semibold" style={{ fontSize: 12, color: c.gold }}>
                  Tümünü Oku
                </AText>
              </Pressable>
            }
          />
          {liveEvents.slice(0, 12).map((ev) => (
            <Pressable
              key={ev.id}
              onPress={() => {
                if (ev.route) router.push(ev.route as never);
              }}
            >
              <Panel padding={12} style={{ borderColor: ev.readAt ? c.border : c.goldBorder }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      marginTop: 5,
                      backgroundColor: ev.readAt ? c.muted : c.gold,
                    }}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AText weight="semibold" style={{ fontSize: 13.5 }}>
                      {ev.title}
                    </AText>
                    <AText muted style={{ fontSize: 12 }}>
                      {ev.body}
                    </AText>
                  </View>
                </View>
              </Panel>
            </Pressable>
          ))}
        </View>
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
                    useUi.getState().setKasaTabIntent('debts');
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
