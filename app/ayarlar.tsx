import { useRouter } from 'expo-router';
import {
  Bell,
  BellRing,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Cloud,
  Database,
  EyeOff,
  FileDown,
  FolderLock,
  Moon,
  Pencil,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  User,
  X,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Keyboard, Platform, Pressable, Switch, TextInput, View } from 'react-native';
import { Divider } from '@/components/TxRow';
import { AText } from '@/components/ui/AText';
import { DetailPageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { GoldButton, SecondaryButton } from '@/components/ui/Parts';
import { Screen, SectionTitle } from '@/components/ui/Screen';
import { buildCalendarMonth, filterUpcomingAlerts } from '@/domain/calendar';
import { addMonthsKey, monthKey, todayISO } from '@/domain/dates';
import { buildSampleTestNotification } from '@/domain/reminders';
import { success, tap } from '@/lib/haptics';
import { sendTestNotification } from '@/lib/notifications';
import { useAuth } from '@/store/useAuth';
import { DEFAULT_REMINDERS } from '@/store/createAurumStore';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useDerived } from '@/store/useDerived';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';
import { FONT_FAMILY } from '@/theme/typography';

export default function AyarlarScreen() {
  const c = useColors();
  const router = useRouter();
  const profile = useAurum((s) => s.profile);
  const docsCount = useAurum((s) => s.documents.length);
  const txCount = useAurum((s) => s.transactions.length);
  const lotsCount = useAurum((s) => s.lots.length);
  const debtsCount = useAurum((s) => s.debts.length);
  const goals = useAurum((s) => s.goals);
  const recurring = useAurum((s) => s.recurring);
  const accounts = useAurum((s) => s.accounts);
  const debts = useAurum((s) => s.debts);
  const transactions = useAurum((s) => s.transactions);
  const prices = useAurum((s) => s.prices);
  const auth = useAuth();
  const d = useDerived();
  const openReportExport = useUi((s) => s.openReportExport);
  const showToast = useUi((s) => s.showToast);

  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(profile.name);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [confirmSample, setConfirmSample] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [busyTest, setBusyTest] = useState(false);

  const hasUserData = txCount > 0 || lotsCount > 0 || debtsCount > 0 || docsCount > 0;

  const cloudMeta = useMemo(() => {
    if (!auth.configured) {
      return { subtitle: 'Yerel mod aktif', badge: 'Yerel', badgeBg: c.surface2, badgeFg: c.muted };
    }
    if (!auth.user) {
      return { subtitle: 'Giriş yap veya kayıt ol', badge: 'Hazır', badgeBg: c.goldSoft, badgeFg: c.gold };
    }
    if (auth.syncStatus === 'syncing') {
      return { subtitle: 'Bulutla eşitleniyor...', badge: 'Eşitleniyor', badgeBg: c.goldSoft, badgeFg: c.gold };
    }
    if (auth.syncStatus === 'error') {
      return { subtitle: 'Eşitleme hatası · Dokunup kontrol et', badge: 'Hata', badgeBg: c.negSoft, badgeFg: c.neg };
    }
    if (auth.syncStatus === 'offline') {
      return { subtitle: 'Çevrimdışı · Bağlanınca eşitlenir', badge: 'Çevrimdışı', badgeBg: c.warningSoft, badgeFg: c.warning };
    }
    if (auth.pendingChanges) {
      return { subtitle: 'Değişiklikler eşitleniyor...', badge: 'Bekliyor', badgeBg: c.goldSoft, badgeFg: c.gold };
    }
    const time = auth.lastSyncedAt
      ? new Date(auth.lastSyncedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
      : null;
    return {
      subtitle: time ? `Otomatik eşitleme açık · Son: ${time}` : 'Otomatik eşitleme açık',
      badge: 'Bağlı',
      badgeBg: c.posSoft,
      badgeFg: c.pos,
    };
  }, [auth.configured, auth.user, auth.syncStatus, auth.pendingChanges, auth.lastSyncedAt, c]);

  const startEditName = () => {
    tap();
    setDraftName(profile.name);
    setEditingName(true);
  };

  const saveName = () => {
    tap();
    Keyboard.dismiss();
    aurumStore.getState().setProfile({ name: draftName.trim() });
    setEditingName(false);
    showToast('İsim güncellendi');
  };

  const handleTestNotif = async () => {
    tap();
    setBusyTest(true);
    try {
      const today = todayISO();
      const prefs = profile.reminders ?? DEFAULT_REMINDERS;
      const m1 = monthKey(today);
      const m2 = addMonthsKey(m1, 1);
      const cal1 = buildCalendarMonth(m1, today, {
        recurring,
        accounts,
        balances: d.balances,
        debts,
        prices,
        transactions,
      });
      const cal2 = buildCalendarMonth(m2, today, {
        recurring,
        accounts,
        balances: d.balances,
        debts,
        prices,
        transactions,
      });
      const upcoming = filterUpcomingAlerts([...cal1.events, ...cal2.events], today, prefs);
      const preview = buildSampleTestNotification({
        today,
        calendarEvents: upcoming,
        goals,
        hidden: profile.hideBalances,
      });
      const res = await sendTestNotification(3, preview);
      if (res.ok) success();
      showToast(res.message, 'info');
    } finally {
      setBusyTest(false);
    }
  };

  const applySampleData = () => {
    tap();
    aurumStore.getState().loadSample();
    setConfirmSample(false);
    success();
    showToast('Örnek veriler yüklendi');
  };

  return (
    <Screen
      tabs={false}
      header={<DetailPageHeader title="Ayarlar" subtitle="Profil, bulut ve tercihler" />}
    >
      {/* 1. Hesap & Bulut (Birleşik Kompakt Kart) */}
      <Panel padding={0}>
        {/* Profil Satırı */}
        <View style={{ paddingHorizontal: SPACING.base, paddingVertical: 14, gap: SPACING.sm }}>
          {editingName ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TextInput
                value={draftName}
                onChangeText={setDraftName}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={saveName}
                placeholder="Adın (ör. Melih)"
                placeholderTextColor={c.placeholder}
                accessibilityLabel="Adın"
                style={{
                  flex: 1,
                  minHeight: 42,
                  borderRadius: RADIUS.md,
                  borderWidth: 1,
                  borderColor: c.goldBorder,
                  backgroundColor: c.surface2,
                  paddingHorizontal: 12,
                  color: c.text,
                  fontFamily: FONT_FAMILY.semibold,
                  fontSize: 14.5,
                  ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
                }}
              />
              <Pressable
                onPress={saveName}
                accessibilityLabel="Kaydet"
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  height: 40,
                  paddingHorizontal: 13,
                  borderRadius: RADIUS.md,
                  backgroundColor: c.gold,
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                <Check size={15} color={c.onGold} strokeWidth={2.3} />
                <AText weight="bold" style={{ fontSize: 13, color: c.onGold }}>
                  Kaydet
                </AText>
              </Pressable>
              <Pressable
                onPress={() => setEditingName(false)}
                accessibilityLabel="Vazgeç"
                style={({ pressed }) => ({
                  width: 38,
                  height: 40,
                  borderRadius: RADIUS.md,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: c.surface2,
                  borderWidth: 1,
                  borderColor: c.border,
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <X size={15} color={c.muted} />
              </Pressable>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: RADIUS.md,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: c.goldSoft,
                  borderWidth: 1,
                  borderColor: c.goldBorder,
                }}
              >
                <User size={18} color={c.gold} strokeWidth={2} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AText weight="bold" style={{ fontSize: 15.5 }} numberOfLines={1}>
                  {profile.name.trim() || 'İsim belirle'}
                </AText>
                <AText weight="medium" muted style={{ fontSize: 12 }} numberOfLines={1}>
                  {auth.user?.email ?? 'Ana sayfa karşılamasında görünür'}
                </AText>
              </View>
              <Pressable
                onPress={startEditName}
                accessibilityLabel="Adını düzenle"
                style={({ pressed }) => ({
                  width: 34,
                  height: 34,
                  borderRadius: RADIUS.sm,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: c.surface2,
                  borderWidth: 1,
                  borderColor: c.border,
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <Pencil size={14} color={c.muted} strokeWidth={2} />
              </Pressable>
            </View>
          )}
        </View>

        <View style={{ paddingHorizontal: SPACING.base }}>
          <Divider inset={0} />
        </View>

        {/* Bulut Hesabı Satırı */}
        <Pressable
          onPress={() => {
            tap();
            router.push('/giris');
          }}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingHorizontal: SPACING.base,
            paddingVertical: 14,
            opacity: pressed ? 0.76 : 1,
          })}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: RADIUS.sm,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: auth.user ? c.posSoft : c.surface2,
            }}
          >
            <Cloud size={17} color={auth.user ? c.pos : c.gold} />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <AText weight="semibold" style={{ fontSize: 14.5 }}>
              Aurum Bulut
            </AText>
            <AText weight="medium" muted style={{ fontSize: 12 }} numberOfLines={1}>
              {cloudMeta.subtitle}
            </AText>
          </View>
          <View
            style={{
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: RADIUS.pill,
              backgroundColor: cloudMeta.badgeBg,
            }}
          >
            <AText weight="semibold" style={{ fontSize: 11, color: cloudMeta.badgeFg }}>
              {cloudMeta.badge}
            </AText>
          </View>
          <ChevronRight size={15} color={c.muted} />
        </Pressable>
      </Panel>

      {/* 2. Tercihler & Finans Araçları (Tek Birleşik Liste) */}
      <View style={{ gap: SPACING.sm }}>
        <SectionTitle title="Tercihler" />
        <Panel padding={0}>
          {/* Görünüm (Inline Pill Seçici) */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              paddingHorizontal: SPACING.base,
              paddingVertical: 12,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1 }}>
              {profile.theme === 'dark' ? (
                <Moon size={17} color={c.gold} strokeWidth={2} />
              ) : (
                <Sun size={17} color={c.gold} strokeWidth={2} />
              )}
              <AText weight="semibold" style={{ fontSize: 14.5 }}>
                Görünüm
              </AText>
            </View>
            <View
              style={{
                flexDirection: 'row',
                backgroundColor: c.surface2,
                borderRadius: RADIUS.pill,
                borderWidth: 1,
                borderColor: c.border,
                padding: 3,
                gap: 2,
              }}
            >
              {(
                [
                  { key: 'dark', label: 'Koyu' },
                  { key: 'light', label: 'Açık' },
                ] as const
              ).map((opt) => {
                const active = profile.theme === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => {
                      tap();
                      aurumStore.getState().setProfile({ theme: opt.key });
                    }}
                    style={({ pressed }) => ({
                      minHeight: 30,
                      paddingHorizontal: 12,
                      borderRadius: RADIUS.pill,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: active ? c.goldSoft : 'transparent',
                      borderWidth: active ? 1 : 0,
                      borderColor: active ? c.goldBorder : 'transparent',
                      opacity: pressed ? 0.78 : 1,
                    })}
                  >
                    <AText
                      weight={active ? 'bold' : 'medium'}
                      style={{ fontSize: 12, color: active ? c.gold : c.muted }}
                    >
                      {opt.label}
                    </AText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ paddingHorizontal: SPACING.base }}>
            <Divider inset={0} />
          </View>

          {/* Bakiyeleri Gizle */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              paddingHorizontal: SPACING.base,
              paddingVertical: 12,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1 }}>
              <EyeOff size={17} color={c.muted} strokeWidth={2} />
              <View style={{ flex: 1, gap: 1 }}>
                <AText weight="semibold" style={{ fontSize: 14.5 }}>
                  Bakiyeleri gizle
                </AText>
                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                  Tutarlar ••••• olarak görünür
                </AText>
              </View>
            </View>
            <Switch
              value={profile.hideBalances}
              onValueChange={(hideBalances) => aurumStore.getState().setProfile({ hideBalances })}
              trackColor={{ false: c.surface3, true: c.gold }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={{ paddingHorizontal: SPACING.base }}>
            <Divider inset={0} />
          </View>

          {/* Bildirimler */}
          <Pressable
            onPress={() => {
              tap();
              router.push('/bildirimler');
            }}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 11,
              paddingHorizontal: SPACING.base,
              paddingVertical: 13.5,
              opacity: pressed ? 0.76 : 1,
            })}
          >
            <Bell size={17} color={c.gold} strokeWidth={2} />
            <View style={{ flex: 1, gap: 1 }}>
              <AText weight="semibold" style={{ fontSize: 14.5 }}>
                Bildirimler
              </AText>
              <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                Hedef geri sayımları, borç ve fatura uyarıları
              </AText>
            </View>
            <ChevronRight size={15} color={c.muted} />
          </Pressable>

          <View style={{ paddingHorizontal: SPACING.base }}>
            <Divider inset={0} />
          </View>

          {/* Belge Kasası */}
          <Pressable
            onPress={() => {
              tap();
              router.push('/belgeler');
            }}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 11,
              paddingHorizontal: SPACING.base,
              paddingVertical: 13.5,
              opacity: pressed ? 0.76 : 1,
            })}
          >
            <FolderLock size={17} color={c.gold} strokeWidth={2} />
            <View style={{ flex: 1, gap: 1 }}>
              <AText weight="semibold" style={{ fontSize: 14.5 }}>
                Belge Kasası
              </AText>
              <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                {docsCount} kayıtlı belge · şifreli özel alan
              </AText>
            </View>
            <ChevronRight size={15} color={c.muted} />
          </Pressable>

          <View style={{ paddingHorizontal: SPACING.base }}>
            <Divider inset={0} />
          </View>

          {/* PDF Rapor Oluştur */}
          <Pressable
            onPress={() => {
              tap();
              openReportExport();
            }}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 11,
              paddingHorizontal: SPACING.base,
              paddingVertical: 13.5,
              opacity: pressed ? 0.76 : 1,
            })}
          >
            <FileDown size={17} color={c.text} strokeWidth={2} />
            <View style={{ flex: 1, gap: 1 }}>
              <AText weight="semibold" style={{ fontSize: 14.5 }}>
                PDF Finansal Rapor
              </AText>
              <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                Aylık özet, hesap ekstresi ve portföy çıktısı
              </AText>
            </View>
            <ChevronRight size={15} color={c.muted} />
          </Pressable>
        </Panel>
      </View>

      {/* 3. Veri & Gelişmiş (Varsayılan olarak gizli / katlanır) */}
      <Panel padding={0}>
        <Pressable
          onPress={() => {
            tap();
            setConfirmSample(false);
            setConfirmReset(false);
            setAdvancedOpen((v) => !v);
          }}
          accessibilityLabel="Veri ve Gelişmiş"
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 11,
            paddingHorizontal: SPACING.base,
            paddingVertical: 14,
            opacity: pressed ? 0.76 : 1,
          })}
        >
          <SlidersHorizontal size={17} color={c.muted} strokeWidth={2} />
          <View style={{ flex: 1, gap: 1 }}>
            <AText weight="semibold" style={{ fontSize: 14.5 }}>
              Veri &amp; Gelişmiş
            </AText>
            <AText weight="medium" muted style={{ fontSize: 11.5 }}>
              Test bildirimi, örnek veri ve sıfırlama
            </AText>
          </View>
          {advancedOpen ? <ChevronUp size={16} color={c.muted} /> : <ChevronRight size={16} color={c.muted} />}
        </Pressable>

        {advancedOpen ? (
          <>
            <View style={{ paddingHorizontal: SPACING.base }}>
              <Divider inset={0} />
            </View>

            {/* Test Bildirimi */}
            <Pressable
              onPress={() => !busyTest && void handleTestNotif()}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 11,
                paddingHorizontal: SPACING.base,
                paddingVertical: 13,
                opacity: pressed || busyTest ? 0.65 : 1,
              })}
            >
              <BellRing size={16} color={c.gold} strokeWidth={2} />
              <View style={{ flex: 1, gap: 1 }}>
                <AText weight="semibold" style={{ fontSize: 14 }}>
                  Test bildirimi gönder (3 sn)
                </AText>
                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                  Telefonda bildirim kurulumunu kontrol et
                </AText>
              </View>
            </Pressable>

            <View style={{ paddingHorizontal: SPACING.base }}>
              <Divider inset={0} />
            </View>

            {/* Örnek Veri Yükle */}
            {confirmSample ? (
              <View style={{ padding: SPACING.base, gap: SPACING.sm }}>
                <AText weight="semibold" style={{ fontSize: 12.5, color: c.warning }}>
                  Mevcut verilerin üzerine örnek veri yazılsın mı?
                </AText>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <SecondaryButton label="Vazgeç" small onPress={() => setConfirmSample(false)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <GoldButton label="Örnek veriyi yükle" small onPress={applySampleData} />
                  </View>
                </View>
              </View>
            ) : (
              <Pressable
                onPress={() => (hasUserData ? setConfirmSample(true) : applySampleData())}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 11,
                  paddingHorizontal: SPACING.base,
                  paddingVertical: 13,
                  opacity: pressed ? 0.76 : 1,
                })}
              >
                <Database size={16} color={c.muted} strokeWidth={2} />
                <View style={{ flex: 1, gap: 1 }}>
                  <AText weight="semibold" style={{ fontSize: 14 }}>
                    Örnek veri yükle
                  </AText>
                  <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                    Uygulamayı hazır demo verileriyle dene
                  </AText>
                </View>
              </Pressable>
            )}

            <View style={{ paddingHorizontal: SPACING.base }}>
              <Divider inset={0} />
            </View>

            {/* Tüm Verileri Sil */}
            {confirmReset ? (
              <View style={{ padding: SPACING.base, gap: SPACING.sm }}>
                <AText weight="semibold" style={{ fontSize: 12.5, color: c.neg }}>
                  Tüm işlemler, hesaplar, belgeler ve hedefler silinecek. Emin misin?
                </AText>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <SecondaryButton label="Vazgeç" small onPress={() => setConfirmReset(false)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <GoldButton
                      label="Evet, sıfırla"
                      small
                      variant="danger"
                      onPress={() => {
                        aurumStore.getState().resetAll();
                        setConfirmReset(false);
                        showToast('Yerel veriler temizlendi', 'info');
                      }}
                    />
                  </View>
                </View>
              </View>
            ) : (
              <Pressable
                onPress={() => setConfirmReset(true)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 11,
                  paddingHorizontal: SPACING.base,
                  paddingVertical: 13,
                  opacity: pressed ? 0.76 : 1,
                })}
              >
                <Trash2 size={16} color={c.neg} strokeWidth={2} />
                <AText weight="semibold" style={{ fontSize: 14, color: c.neg }}>
                  Tüm verileri sıfırla
                </AText>
              </Pressable>
            )}
          </>
        ) : null}
      </Panel>

      {/* 4. Minimal Aurum Marka Alt Bilgisi */}
      <View style={{ alignItems: 'center', gap: 4, paddingVertical: SPACING.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Sparkles size={13} color={c.gold} strokeWidth={2} />
          <AText weight="bold" style={{ fontSize: 12, letterSpacing: 2.2, color: c.gold }}>
            AURUM
          </AText>
          <AText weight="medium" muted tabular style={{ fontSize: 11.5 }}>
            v2.0
          </AText>
        </View>
        <AText weight="medium" muted style={{ fontSize: 11.5, textAlign: 'center' }}>
          Row Level Security korumalı · Yerel öncelikli kişisel finans
        </AText>
      </View>
    </Screen>
  );
}
