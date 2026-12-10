import { useRouter } from 'expo-router';
import {
  Bell,
  Check,
  ChevronRight,
  Cloud,
  EyeOff,
  FileDown,
  FolderLock,
  Laptop,
  Lock,
  LogOut,
  Moon,
  Pencil,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Keyboard, Platform, Pressable, Switch, TextInput, View } from 'react-native';
import { Divider } from '@/components/TxRow';
import { AText } from '@/components/ui/AText';
import { DetailPageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { PinLockGate } from '@/components/ui/PinLockGate';
import { Screen, SectionTitle } from '@/components/ui/Screen';
import { Sheet } from '@/components/ui/Sheet';
import { tap } from '@/lib/haptics';
import { checkAndApplyOtaUpdate } from '@/lib/otaUpdates';
import { getLocalVaultPinHash, saveLocalVaultPinHash } from '@/lib/vaultLock';
import {
  type ActiveDevice,
  fetchActiveDevices,
  getMobileDeviceKey,
  heartbeatMobileDevice,
  revokeActiveDevice,
} from '@/lib/supabase/devicesAndRooms';
import { useAuth } from '@/store/useAuth';
import { aurumStore, useAurum } from '@/store/useAurum';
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
  const auth = useAuth();
  const openReportExport = useUi((s) => s.openReportExport);
  const showToast = useUi((s) => s.showToast);

  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(profile.name);
  const [devices, setDevices] = useState<ActiveDevice[]>([]);
  const [currentDeviceKey, setCurrentDeviceKey] = useState('');
  const [hasVaultPin, setHasVaultPin] = useState(Boolean(profile.vaultPinHash));
  const [pinSetupOpen, setPinSetupOpen] = useState(false);

  useEffect(() => {
    void getLocalVaultPinHash().then((saved) => {
      setHasVaultPin(Boolean(profile.vaultPinHash || saved));
    });
  }, [profile.vaultPinHash]);

  const loadDevices = useCallback(async () => {
    if (!auth.user) {
      setDevices([]);
      return;
    }
    try {
      const hb = await heartbeatMobileDevice(auth.user.id);
      if (hb.revoked) {
        await auth.signOut();
        showToast('Bu cihazın oturumu uzaktan kapatıldı.');
        return;
      }
      const key = await getMobileDeviceKey();
      setCurrentDeviceKey(key);
      const list = await fetchActiveDevices(auth.user.id);
      setDevices(list);
    } catch {
      // yoksay
    }
  }, [auth.user, auth.signOut, showToast]);

  useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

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

  return (
    <Screen
      tabs={false}
      header={<DetailPageHeader title="Ayarlar" subtitle="Profil, bulut ve tercihler" />}
    >
      {/* 1. Hesap & Bulut (Birleşik Kompakt Kart) */}
      <Panel padding={0}>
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

        {auth.user ? (
          <>
            <View style={{ paddingHorizontal: SPACING.base }}>
              <Divider inset={0} />
            </View>
            <Pressable
              onPress={() => {
                tap();
                router.push('/qr-giris');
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
                  backgroundColor: c.goldSoft,
                }}
              >
                <QrCode size={17} color={c.gold} />
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <AText weight="semibold" style={{ fontSize: 14.5 }}>
                  Web&apos;e QR ile Bağlan
                </AText>
                <AText weight="medium" muted style={{ fontSize: 12 }} numberOfLines={1}>
                  aurum-web-rouge.vercel.app · QR kodu okutarak aç
                </AText>
              </View>
              <ChevronRight size={15} color={c.muted} />
            </Pressable>
          </>
        ) : null}
      </Panel>

      {/* 2. Tercihler & Finans Araçları */}
      <View style={{ gap: SPACING.sm }}>
        <SectionTitle title="Tercihler" />
        <Panel padding={0}>
          {/* Görünüm */}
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
        </Panel>
      </View>

      {/* Güvenlik & Kasa Kilidi */}
      <View style={{ gap: SPACING.sm }}>
        <SectionTitle title="Güvenlik & Kasa Kilidi" />
        <Panel padding={0}>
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
              <Lock size={17} color={c.gold} strokeWidth={2} />
              <View style={{ flex: 1, gap: 1 }}>
                <AText weight="semibold" style={{ fontSize: 14.5 }}>
                  Kasa Sekmesine Şifre Koy
                </AText>
                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                  {profile.kasaLockEnabled ? 'Aktif · Kasa sekmesi PIN / Face ID ister' : 'Kasa sekmesini 6 haneli PIN ile kilitle'}
                </AText>
              </View>
            </View>
            <Switch
              value={Boolean(profile.kasaLockEnabled)}
              onValueChange={(next) => {
                tap();
                if (next && !hasVaultPin) {
                  setPinSetupOpen(true);
                  return;
                }
                aurumStore.getState().setProfile({ kasaLockEnabled: next });
                showToast(next ? 'Kasa sekmesi şifreyle kilitlendi.' : 'Kasa sekmesi kilidi kapatıldı.');
              }}
              trackColor={{ false: c.surface3, true: c.gold }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={{ paddingHorizontal: SPACING.base }}>
            <Divider inset={0} />
          </View>

          <Pressable
            onPress={() => {
              tap();
              setPinSetupOpen((v) => !v);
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
            <ShieldCheck size={17} color={c.gold} strokeWidth={2} />
            <View style={{ flex: 1, gap: 1 }}>
              <AText weight="semibold" style={{ fontSize: 14.5 }}>
                {hasVaultPin ? '6 Haneli PIN Kodunu Değiştir' : '6 Haneli Kasa PIN Belirle'}
              </AText>
              <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                Belgeler ve Kasa sekmesi için ortak PIN
              </AText>
            </View>
            <ChevronRight size={15} color={c.muted} />
          </Pressable>

          {hasVaultPin ? (
            <>
              <View style={{ paddingHorizontal: SPACING.base }}>
                <Divider inset={0} />
              </View>
              <Pressable
                onPress={() => {
                  tap();
                  void saveLocalVaultPinHash(null).then(() => {
                    aurumStore.getState().setVaultPinHash(undefined);
                    aurumStore.getState().setProfile({ kasaLockEnabled: false });
                    setHasVaultPin(false);
                    setPinSetupOpen(false);
                    showToast('Kasa şifresi kaldırıldı.');
                  });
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
                <Trash2 size={17} color={c.neg} strokeWidth={2} />
                <View style={{ flex: 1, gap: 1 }}>
                  <AText weight="semibold" style={{ fontSize: 14.5, color: c.neg }}>
                    Kasa Şifresini Kaldır
                  </AText>
                  <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                    Kayıtlı 6 haneli PIN ve Kasa sekmesi kilidini sıfırla
                  </AText>
                </View>
              </Pressable>
            </>
          ) : null}
        </Panel>
      </View>

      <Sheet
        visible={pinSetupOpen}
        title={hasVaultPin ? '6 Haneli PIN Kodunu Değiştir' : '6 Haneli Kasa PIN Belirle'}
        onClose={() => setPinSetupOpen(false)}
      >
        <PinLockGate
          mode="setup"
          embedded
          onUnlocked={() => {
            setHasVaultPin(true);
            setPinSetupOpen(false);
            aurumStore.getState().setProfile({ kasaLockEnabled: true });
            showToast('6 haneli PIN kaydedildi ve Kasa kilidi açıldı.');
          }}
          onCancel={() => setPinSetupOpen(false)}
        />
      </Sheet>

      <View style={{ gap: SPACING.sm }}>
        <SectionTitle title="Araçlar" />
        <Panel padding={0}>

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

          {/* Ortak Borç Odaları */}
          <Pressable
            onPress={() => {
              tap();
              router.push('/ortak-borclar' as never);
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
            <Users size={17} color={c.gold} strokeWidth={2} />
            <View style={{ flex: 1, gap: 1 }}>
              <AText weight="semibold" style={{ fontSize: 14.5 }}>
                Ortak Borç & Taksitler
              </AText>
              <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                Davet koduyla paylaş · şifre ve üye izni yönet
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

          <View style={{ paddingHorizontal: SPACING.base }}>
            <Divider inset={0} />
          </View>

          {/* OTA Güncelleme Kontrolü */}
          <Pressable
            onPress={() => {
              tap();
              void checkAndApplyOtaUpdate().then((res) => {
                showToast(res.message, res.status === 'error' ? 'error' : 'info');
              });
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
            <RefreshCw size={17} color={c.gold} strokeWidth={2} />
            <View style={{ flex: 1, gap: 1 }}>
              <AText weight="semibold" style={{ fontSize: 14.5 }}>
                Güncellemeleri Kontrol Et (OTA)
              </AText>
              <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                Yeni arayüz ve düzeltmeleri doğrudan indir
              </AText>
            </View>
            <ChevronRight size={15} color={c.muted} />
          </Pressable>
        </Panel>
      </View>

      {auth.user ? (
        <View style={{ gap: SPACING.sm }}>
          <SectionTitle
            title="Bağlı Cihazlar & Oturumlar"
            right={
              <Pressable onPress={() => void loadDevices()} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <RefreshCw size={12} color={c.gold} />
                <AText weight="semibold" style={{ fontSize: 12, color: c.gold }}>
                  Yenile
                </AText>
              </Pressable>
            }
          />
          <Panel padding={SPACING.base} gap={SPACING.sm}>
            {devices.length === 0 ? (
              <AText muted style={{ fontSize: 12.5 }}>
                Aktif cihaz listesi için Supabase SQL migration&apos;ını çalıştır.
              </AText>
            ) : (
              devices.map((dev, idx) => {
                const isCurrent = dev.deviceKey === currentDeviceKey;
                return (
                  <View key={dev.id}>
                    {idx > 0 ? <Divider inset={0} /> : null}
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, gap: 10 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                        <View
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: RADIUS.sm,
                            backgroundColor: isCurrent ? c.goldSoft : c.surface2,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {dev.platform === 'web' ? (
                            <Laptop size={15} color={isCurrent ? c.gold : c.muted} />
                          ) : (
                            <Smartphone size={15} color={isCurrent ? c.gold : c.muted} />
                          )}
                        </View>
                        <View style={{ flex: 1 }}>
                          <AText weight="semibold" style={{ fontSize: 13 }} numberOfLines={1}>
                            {dev.deviceLabel}
                          </AText>
                          <AText muted style={{ fontSize: 11 }}>
                            {isCurrent ? 'Bu cihaz · Aktif' : dev.platform.toUpperCase()}
                          </AText>
                        </View>
                      </View>
                      {!isCurrent ? (
                        <Pressable
                          onPress={() => {
                            if (!auth.user) return;
                            void revokeActiveDevice(auth.user.id, dev.id).then(() => {
                              showToast('Cihaz oturumu kapatıldı.');
                              return loadDevices();
                            });
                          }}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 9,
                            paddingVertical: 5,
                            borderRadius: RADIUS.pill,
                            backgroundColor: c.negSoft,
                          }}
                        >
                          <LogOut size={12} color={c.neg} />
                          <AText weight="bold" style={{ fontSize: 11, color: c.neg }}>
                            Kapat
                          </AText>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                );
              })
            )}
          </Panel>
        </View>
      ) : null}

      {/* 3. Minimal Aurum Marka Alt Bilgisi */}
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
