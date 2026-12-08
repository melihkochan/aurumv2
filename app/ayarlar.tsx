import { useRouter } from 'expo-router';
import {
  Bell,
  ChevronRight,
  Cloud,
  FileDown,
  FolderLock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Field, Segmented } from '@/components/ui/Controls';
import { DetailPageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { GoldButton, SecondaryButton } from '@/components/ui/Parts';
import { Screen, SectionTitle } from '@/components/ui/Screen';
import { useAuth } from '@/store/useAuth';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

export default function AyarlarScreen() {
  const c = useColors();
  const router = useRouter();
  const profile = useAurum((s) => s.profile);
  const docsCount = useAurum((s) => s.documents.length);
  const auth = useAuth();
  const openReportExport = useUi((s) => s.openReportExport);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <Screen
      tabs={false}
      header={<DetailPageHeader title="Ayarlar" subtitle="Profil, güvenlik ve görünüm" />}
    >
      {/* 1. Hesap */}
      <View style={{ gap: SPACING.sm }}>
        <SectionTitle title="Hesap" />
        <Panel gap={SPACING.md}>
          <Field
            label="Adın"
            value={profile.name}
            onChangeText={(name) => aurumStore.getState().setProfile({ name })}
            placeholder="Karşılama için"
          />
          <Pressable
            onPress={() => router.push('/giris')}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingVertical: 6,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <Cloud size={17} color={auth.user ? c.pos : c.gold} />
              <View style={{ flex: 1, gap: 1 }}>
                <AText weight="semibold" style={{ fontSize: 14 }}>
                  {auth.user ? auth.user.email : 'Aurum Bulut Hesabı'}
                </AText>
                <AText weight="medium" muted style={{ fontSize: 12 }}>
                  {auth.user
                    ? auth.syncStatus === 'syncing'
                      ? 'Bulutla eşitleniyor...'
                      : auth.syncStatus === 'error'
                        ? 'Eşitleme hatası · Dokunup kontrol et'
                        : auth.syncStatus === 'offline'
                          ? 'Çevrimdışı · Bağlanınca eşitlenir'
                          : auth.pendingChanges
                            ? 'Bekleyen değişiklikler eşitleniyor'
                            : auth.lastSyncedAt
                              ? `Otomatik eşitleme açık · Son: ${new Date(auth.lastSyncedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`
                              : 'Oturum açık · Otomatik eşitleme hazır'
                    : auth.configured
                      ? 'Giriş yap veya kayıt ol'
                      : 'Yerel mod aktif (.env bekleniyor)'}
                </AText>
              </View>
            </View>
            <ChevronRight size={16} color={c.muted} />
          </Pressable>
        </Panel>
      </View>

      {/* 2. Güvenlik */}
      <View style={{ gap: SPACING.sm }}>
        <SectionTitle title="Güvenlik" />
        <Panel gap={SPACING.md}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1, gap: 2 }}>
              <AText weight="semibold" style={{ fontSize: 14 }}>
                Bakiyeleri gizle
              </AText>
              <AText weight="medium" muted style={{ fontSize: 12 }}>
                Tutarlar ••••• olarak görünür
              </AText>
            </View>
            <Switch
              value={profile.hideBalances}
              onValueChange={(hideBalances) => aurumStore.getState().setProfile({ hideBalances })}
              trackColor={{ false: c.surface3, true: c.gold }}
              thumbColor="#FFFFFF"
            />
          </View>
          <View style={{ height: 1, backgroundColor: c.border }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <ShieldCheck size={17} color={c.gold} />
            <AText weight="medium" muted style={{ fontSize: 12, flex: 1 }}>
              Belgeler özel kasada tutulur, Row Level Security yalnızca kendi verine izin verir ve gizli anahtarlar istemcide saklanmaz.
            </AText>
          </View>
        </Panel>
      </View>

      {/* 3. Görünüm */}
      <View style={{ gap: SPACING.sm }}>
        <SectionTitle title="Görünüm" />
        <Panel gap={SPACING.sm}>
          <AText weight="medium" muted style={{ fontSize: 12 }}>
            Tema
          </AText>
          <Segmented
            options={[
              { key: 'dark', label: 'Koyu' },
              { key: 'light', label: 'Açık' },
            ]}
            value={profile.theme}
            onChange={(theme) => aurumStore.getState().setProfile({ theme })}
          />
        </Panel>
      </View>

      {/* 4. Bildirimler */}
      <View style={{ gap: SPACING.sm }}>
        <SectionTitle title="Bildirimler" />
        <Panel onPress={() => router.push('/bildirimler')}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <Bell size={17} color={c.gold} />
              <View style={{ flex: 1 }}>
                <AText weight="semibold" style={{ fontSize: 14 }}>
                  Ödeme &amp; bütçe uyarıları
                </AText>
                <AText weight="medium" muted style={{ fontSize: 12 }}>
                  Yaklaşan taksitler, gider hızı ve hedef hatırlatmaları
                </AText>
              </View>
            </View>
            <ChevronRight size={16} color={c.muted} />
          </View>
        </Panel>
      </View>

      {/* 5. Belgeler & PDF Raporlar */}
      <View style={{ gap: SPACING.sm }}>
        <SectionTitle title="Belgeler" />
        <Panel gap={SPACING.md}>
          <Pressable
            onPress={() => router.push('/belgeler')}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <FolderLock size={17} color={c.gold} />
              <View style={{ flex: 1 }}>
                <AText weight="semibold" style={{ fontSize: 14 }}>
                  Belge Kasası ({docsCount})
                </AText>
                <AText weight="medium" muted style={{ fontSize: 12 }}>
                  Maaş bordroları, fişler ve sözleşmeler
                </AText>
              </View>
            </View>
            <ChevronRight size={16} color={c.muted} />
          </Pressable>
          <View style={{ height: 1, backgroundColor: c.border }} />
          <SecondaryButton
            label="PDF Finansal Rapor Oluştur"
            small
            icon={<FileDown size={15} color={c.text} />}
            onPress={openReportExport}
          />
        </Panel>
      </View>

      {/* 6. Veri ve Senkronizasyon */}
      <View style={{ gap: SPACING.sm }}>
        <SectionTitle title="Veri ve Senkronizasyon" />
        <Panel gap={SPACING.md}>
          <GoldButton
            label="Örnek veri yükle"
            variant="soft"
            onPress={() => {
              aurumStore.getState().loadSample();
              if (router.canGoBack()) router.back();
              else router.replace('/');
            }}
          />
          {confirmReset ? (
            <View style={{ gap: SPACING.sm }}>
              <AText weight="semibold" style={{ fontSize: 13, color: c.neg }}>
                Tüm işlemler, hesaplar, belgeler ve hedefler silinecek. Emin misin?
              </AText>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <SecondaryButton label="Vazgeç" onPress={() => setConfirmReset(false)} />
                </View>
                <View style={{ flex: 1 }}>
                  <GoldButton
                    label="Evet, sil"
                    variant="danger"
                    onPress={() => {
                      aurumStore.getState().resetAll();
                      setConfirmReset(false);
                      if (router.canGoBack()) router.back();
                      else router.replace('/');
                    }}
                  />
                </View>
              </View>
            </View>
          ) : (
            <Pressable onPress={() => setConfirmReset(true)} style={{ alignItems: 'center', paddingVertical: 8 }}>
              <AText weight="semibold" style={{ fontSize: 13.5, color: c.neg }}>
                Tüm verileri sil
              </AText>
            </Pressable>
          )}
        </Panel>
      </View>

      {/* 7. Aurum Hakkında */}
      <View style={{ gap: SPACING.sm }}>
        <SectionTitle title="Aurum Hakkında" />
        <Panel gap={SPACING.sm}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: RADIUS.sm,
                  backgroundColor: c.goldSoft,
                  borderWidth: 1,
                  borderColor: c.goldBorder,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Sparkles size={16} color={c.gold} strokeWidth={2} />
              </View>
              <View style={{ gap: 1 }}>
                <AText weight="bold" style={{ fontSize: 15, letterSpacing: 1.2, color: c.text }}>
                  AURUM
                </AText>
                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                  Kişisel Finans Merkezi
                </AText>
              </View>
            </View>
            <View
              style={{
                paddingHorizontal: 9,
                paddingVertical: 3,
                borderRadius: RADIUS.pill,
                backgroundColor: c.goldSoft,
                borderWidth: 1,
                borderColor: c.goldBorder,
              }}
            >
              <AText weight="bold" tabular style={{ fontSize: 11, color: c.gold }}>
                v2.0
              </AText>
            </View>
          </View>
          <AText weight="medium" muted style={{ fontSize: 12, lineHeight: 18 }}>
            Servet, nakit akışı, borç/alacak, altın portföyü ve belge kasası platformu. Yerel öncelikli mimari ve otomatik bulut eşitleme ile her cihazda hazır.
          </AText>
        </Panel>
      </View>
    </Screen>
  );
}
