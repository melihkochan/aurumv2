import { useRouter } from 'expo-router';
import { CheckCircle2, Cloud, KeyRound, LogOut, Mail, QrCode, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Field, Segmented } from '@/components/ui/Controls';
import { DetailPageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { GoldButton, SecondaryButton } from '@/components/ui/Parts';
import { Screen } from '@/components/ui/Screen';
import { summarizeLocalData } from '@/lib/supabase/migration';
import { useAuth } from '@/store/useAuth';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

type AuthTab = 'signin' | 'signup' | 'forgot';

export default function GirisScreen() {
  const c = useColors();
  const router = useRouter();
  const auth = useAuth();
  const storeState = useAurum((s) => s);

  const [tab, setTab] = useState<AuthTab>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState(storeState.profile.name || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const localSummary = useMemo(() => summarizeLocalData(storeState), [storeState]);

  const syncSubtitle = useMemo(() => {
    if (auth.syncStatus === 'syncing') return 'Bulutla eşitleniyor...';
    if (auth.syncStatus === 'offline') {
      return 'Çevrimdışı · Değişiklikler bağlantı gelince otomatik eşitlenir';
    }
    if (auth.syncStatus === 'error') {
      return 'Eşitleme hatası · Verilerin cihazda güvende';
    }
    if (auth.pendingChanges) {
      return 'Bekleyen değişiklik var · Birazdan buluta gönderilecek';
    }
    if (auth.lastSyncedAt) {
      const time = new Date(auth.lastSyncedAt).toLocaleTimeString('tr-TR', {
        hour: '2-digit',
        minute: '2-digit',
      });
      return `Otomatik eşitleme açık · Son: ${time}`;
    }
    return 'Otomatik eşitleme hazır';
  }, [auth.syncStatus, auth.pendingChanges, auth.lastSyncedAt]);

  const handleSubmit = async () => {
    auth.clearMessages();
    if (tab === 'signin') {
      await auth.signIn(email, password);
    } else if (tab === 'signup') {
      await auth.signUp(email, password, fullName);
    } else {
      await auth.requestPasswordReset(email);
    }
  };

  return (
    <Screen
      tabs={false}
      header={
        <DetailPageHeader
          title={auth.user ? 'Aurum Hesabı' : 'Aurum Bulut'}
          subtitle={auth.user ? auth.user.email : 'İsteğe bağlı şifreli yedekleme ve eşitleme'}
          statusBadge={auth.configured ? (auth.user ? 'Bağlı' : 'Hazır') : 'Yerel'}
        />
      }
    >
      {/* Yapılandırma Durumu */}
      {!auth.configured ? (
        <Panel gap={SPACING.sm} style={{ borderColor: c.goldBorder, backgroundColor: c.goldSoft }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <ShieldAlert size={17} color={c.gold} />
            <AText weight="bold" style={{ fontSize: 14, color: c.gold }}>
              Yerel Mod Aktif (Supabase Yapılandırılmadı)
            </AText>
          </View>
          <AText weight="medium" style={{ fontSize: 12.5, lineHeight: 19 }}>
            EXPO_PUBLIC_SUPABASE_URL ve EXPO_PUBLIC_SUPABASE_ANON_KEY tanımlanmadığı için uygulama tamamen cihaz içi depolama ile çalışıyor. Verilerin güvende; hazır olduğunda .env dosyanı ekleyebilirsin.
          </AText>
        </Panel>
      ) : null}

      {auth.user ? (
        <>
          {/* Oturum Kartı */}
          <Panel gap={SPACING.md}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.md }}>
              <View
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: RADIUS.md,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: c.posSoft,
                }}
              >
                <CheckCircle2 size={20} color={c.pos} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AText weight="bold" style={{ fontSize: 15 }}>
                  Bağlı Hesap
                </AText>
                <AText weight="medium" muted style={{ fontSize: 12.5 }}>
                  {auth.user.email}
                </AText>
                <AText
                  weight="semibold"
                  style={{
                    fontSize: 11.5,
                    color:
                      auth.syncStatus === 'error'
                        ? c.neg
                        : auth.syncStatus === 'offline'
                          ? c.warning
                          : auth.syncStatus === 'synced'
                            ? c.pos
                            : c.gold,
                  }}
                >
                  {syncSubtitle}
                </AText>
              </View>
            </View>

            {auth.error ? (
              <AText weight="semibold" style={{ fontSize: 12.5, color: c.neg }}>
                {auth.error}
              </AText>
            ) : null}

            {auth.info ? (
              <AText weight="semibold" style={{ fontSize: 12.5, color: c.pos }}>
                {auth.info}
              </AText>
            ) : null}

            <GoldButton
              label={auth.syncStatus === 'syncing' ? 'Eşitleniyor...' : 'Şimdi Eşitle'}
              loading={auth.syncStatus === 'syncing'}
              icon={<RefreshCw size={16} color={c.onGold} />}
              onPress={() => auth.syncNow()}
            />

            <SecondaryButton
              label="Web'e QR ile Bağlan"
              icon={<QrCode size={15} color={c.gold} />}
              onPress={() => router.push('/qr-giris')}
            />

            <SecondaryButton
              label="Çıkış Yap (Yerel veri korunur)"
              icon={<LogOut size={15} color={c.text} />}
              onPress={() => auth.signOut()}
            />
          </Panel>

          {/* Şifre Güncelleme */}
          <Panel gap={SPACING.md}>
            <AText weight="bold" style={{ fontSize: 15 }}>
              Şifre Güncelle
            </AText>
            <Field
              label="Yeni şifre"
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              placeholder="En az 6 karakter"
              leftIcon={<KeyRound size={16} color={c.muted} />}
            />
            <SecondaryButton
              label="Şifreyi Güncelle"
              small
              disabled={newPassword.length < 6}
              loading={auth.loading}
              onPress={async () => {
                const ok = await auth.updatePassword(newPassword);
                if (ok) setNewPassword('');
              }}
            />
          </Panel>

          {/* Verileri Sıfırla (Cihaz + Bulut) */}
          <Panel gap={SPACING.md}>
            <AText weight="bold" style={{ fontSize: 15 }}>
              Test Verilerini Sıfırla (Cihaz + Bulut)
            </AText>
            <AText weight="medium" muted style={{ fontSize: 12.5 }}>
              Hesabın açık kalır; cihazdaki ve Supabase bulutundaki tüm işlemler, hesap bakiyeleri, lotlar, borçlar ve hedefler sıfırlanır.
            </AText>
            {confirmWipe ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <SecondaryButton label="Vazgeç" small onPress={() => setConfirmWipe(false)} />
                </View>
                <View style={{ flex: 1 }}>
                  <GoldButton
                    label="Evet, sıfırla"
                    small
                    variant="danger"
                    loading={auth.loading}
                    onPress={async () => {
                      const ok = await auth.wipeAllData();
                      if (ok) setConfirmWipe(false);
                    }}
                  />
                </View>
              </View>
            ) : (
              <SecondaryButton
                label="Cihaz + Bulut Verilerini Sıfırla"
                small
                icon={<Trash2 size={14} color={c.neg} />}
                onPress={() => setConfirmWipe(true)}
              />
            )}
          </Panel>

          {/* Hesap Silme */}
          <Panel gap={SPACING.md}>
            <AText weight="bold" style={{ fontSize: 15, color: c.neg }}>
              Bulut Hesabını Sil
            </AText>
            <AText weight="medium" muted style={{ fontSize: 12.5 }}>
              Buluttaki tüm tabloların ve özel belgelerin kalıcı olarak silinir. Cihazdaki yerel kopyayı koruyabilirsin.
            </AText>
            {confirmDelete ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <SecondaryButton label="Vazgeç" small onPress={() => setConfirmDelete(false)} />
                </View>
                <View style={{ flex: 1 }}>
                  <GoldButton
                    label="Kalıcı Sil"
                    small
                    variant="danger"
                    loading={auth.loading}
                    onPress={async () => {
                      const ok = await auth.deleteAccount();
                      if (ok) {
                        setConfirmDelete(false);
                        aurumStore.getState();
                      }
                    }}
                  />
                </View>
              </View>
            ) : (
              <GoldButton
                label="Bulut Hesabımı Sil"
                variant="danger"
                small
                icon={<Trash2 size={14} color={c.neg} />}
                onPress={() => setConfirmDelete(true)}
              />
            )}
          </Panel>
        </>
      ) : (
        <>
          <Segmented
            options={[
              { key: 'signin', label: 'Giriş Yap' },
              { key: 'signup', label: 'Kayıt Ol' },
              { key: 'forgot', label: 'Şifre Sıfırla' },
            ]}
            value={tab}
            onChange={(t) => {
              auth.clearMessages();
              setTab(t);
            }}
          />

          <Panel gap={SPACING.md}>
            {tab === 'signup' ? (
              <Field
                label="Adın"
                value={fullName}
                onChangeText={setFullName}
                placeholder="ör. Melih"
              />
            ) : null}

            <Field
              label="E-posta"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="ornek@aurum.app"
              leftIcon={<Mail size={16} color={c.muted} />}
            />

            {tab !== 'forgot' ? (
              <Field
                label="Şifre"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder="••••••••"
                leftIcon={<KeyRound size={16} color={c.muted} />}
              />
            ) : null}

            {auth.error ? (
              <AText weight="semibold" style={{ fontSize: 12.5, color: c.neg }}>
                {auth.error}
              </AText>
            ) : null}

            {auth.info ? (
              <AText weight="semibold" style={{ fontSize: 12.5, color: c.pos }}>
                {auth.info}
              </AText>
            ) : null}

            <GoldButton
              label={tab === 'signin' ? 'Giriş Yap' : tab === 'signup' ? 'Hesap Oluştur' : 'Sıfırlama Bağlantısı Gönder'}
              loading={auth.loading}
              disabled={!auth.configured || !email.trim() || (tab !== 'forgot' && password.length < 6)}
              icon={<Cloud size={16} color={c.onGold} />}
              onPress={handleSubmit}
            />

            {(tab === 'signup' || (tab === 'signin' && auth.error?.includes('doğrulanmamış'))) &&
            auth.configured &&
            email.trim() ? (
              <Pressable onPress={() => auth.resendVerification(email)} style={{ alignItems: 'center', paddingVertical: 4 }}>
                <AText weight="semibold" style={{ fontSize: 12, color: c.gold }}>
                  Doğrulama e-postasını tekrar gönder
                </AText>
              </Pressable>
            ) : null}
          </Panel>
        </>
      )}

      {/* Yerel Veri Göç Özeti */}
      <Panel elevated gap={8}>
        <AText weight="bold" style={{ fontSize: 14 }}>
          Cihazdaki Yerel Verilerin
        </AText>
        <AText weight="medium" muted style={{ fontSize: 12.5, lineHeight: 19 }}>
          {localSummary.accounts} hesap · {localSummary.transactions} işlem · {localSummary.debts} borç/alacak · {localSummary.goals} hedef · {localSummary.documents} belge
        </AText>
        <AText weight="medium" muted style={{ fontSize: 11.5 }}>
          Hesap oluşturduğunda mevcut verilerin silinmez; doğrulamadan sonra tek dokunuşla kopyasız biçimde buluta aktarılır.
        </AText>
      </Panel>
    </Screen>
  );
}
