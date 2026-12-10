import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { CheckCircle2, KeyRound, Laptop, QrCode, ShieldCheck, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Field } from '@/components/ui/Controls';
import { DetailPageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { GoldButton, SecondaryButton } from '@/components/ui/Parts';
import { Screen } from '@/components/ui/Screen';
import { success, tap } from '@/lib/haptics';
import {
  approveQrSession,
  fetchQrPreview,
  normalizePairCode,
  parseQrPayload,
  type ParsedQrPayload,
  type QrPreview,
} from '@/lib/supabase/qrApprove';
import { useAuth } from '@/store/useAuth';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

export default function QrGirisScreen() {
  const c = useColors();
  const router = useRouter();
  const auth = useAuth();
  const showToast = useUi((s) => s.showToast);

  const [permission, requestPermission] = useCameraPermissions();
  const [scannedPayload, setScannedPayload] = useState<ParsedQrPayload | null>(null);
  const [preview, setPreview] = useState<QrPreview | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [approving, setApproving] = useState(false);
  const [approvedDevice, setApprovedDevice] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) {
      void requestPermission();
    }
  }, [permission, requestPermission]);

  const loadPreview = useCallback(async (payload: ParsedQrPayload) => {
    setError('');
    setLoadingPreview(true);
    try {
      const info = await fetchQrPreview(payload);
      if (!info.found) {
        setError('QR kodu bulunamadı veya süresi dolmuş.');
        setScannedPayload(null);
        setPreview(null);
        return;
      }
      if (info.expired || info.status !== 'pending') {
        setError(
          info.status === 'approved' || info.status === 'claimed'
            ? 'Bu QR kodu zaten kullanılmış.'
            : 'QR kodunun süresi dolmuş. Web ekranında yenile.',
        );
        setScannedPayload(null);
        setPreview(null);
        return;
      }
      setScannedPayload({ id: info.id, code: info.pairCode });
      setPreview(info);
    } catch (ex) {
      setError(ex instanceof Error ? ex.message : 'QR bilgisi alınamadı.');
      setScannedPayload(null);
      setPreview(null);
    } finally {
      setLoadingPreview(false);
    }
  }, []);

  const handleBarcodeScanned = ({ data }: { data: string }) => {
    if (scannedPayload || loadingPreview || approving || approvedDevice) return;
    const parsed = parseQrPayload(data);
    if (!parsed) return;
    tap();
    void loadPreview(parsed);
  };

  const handleManualLookup = () => {
    const clean = normalizePairCode(manualCode);
    if (clean.length < 6) {
      setError('Web ekranındaki 8 haneli eşleştirme kodunu gir.');
      return;
    }
    tap();
    void loadPreview({ code: clean });
  };

  const handleApprove = async () => {
    if (!scannedPayload) return;
    setError('');
    setApproving(true);
    try {
      const res = await approveQrSession(scannedPayload);
      success();
      setApprovedDevice(res.deviceLabel ?? preview?.deviceLabel ?? 'Web Tarayıcı');
      showToast('Web oturumu açıldı');
    } catch (ex) {
      setError(ex instanceof Error ? ex.message : 'Web girişi onaylanamadı.');
    } finally {
      setApproving(false);
    }
  };

  const resetScanner = () => {
    setScannedPayload(null);
    setPreview(null);
    setApprovedDevice(null);
    setError('');
  };

  return (
    <Screen
      tabs={false}
      header={<DetailPageHeader title="Web'e QR ile Bağlan" subtitle="Bilgisayardaki QR kodu kamerayla okut" />}
    >
      {!auth.user ? (
        <Panel gap={SPACING.md}>
          <AText weight="bold" style={{ fontSize: 15 }}>
            Önce Telefonda Giriş Yapmalısın
          </AText>
          <AText weight="medium" muted style={{ fontSize: 13, lineHeight: 19 }}>
            Web oturumunu onaylamak için önce Aurum Bulut hesabına giriş yap.
          </AText>
          {error ? (
            <AText weight="semibold" style={{ fontSize: 12.5, color: c.neg }}>
              {error}
            </AText>
          ) : null}
          <GoldButton label="Aurum Bulut'a git" onPress={() => router.replace('/giris')} />
        </Panel>
      ) : approvedDevice ? (
        <Panel gap={SPACING.md}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: RADIUS.md,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: c.posSoft,
              }}
            >
              <CheckCircle2 size={22} color={c.pos} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AText weight="bold" style={{ fontSize: 15.5 }}>
                Web Oturumu Onaylandı
              </AText>
              <AText weight="medium" muted style={{ fontSize: 12.5 }}>
                {approvedDevice} · {auth.user.email}
              </AText>
            </View>
          </View>
          <AText weight="medium" muted style={{ fontSize: 12.5, lineHeight: 18 }}>
            Bilgisayarındaki Aurum sayfası birkaç saniye içinde hesabını otomatik olarak açacak. Telefonundaki oturumun açık kalmaya devam eder.
          </AText>
          <GoldButton label="Tamam" onPress={() => router.back()} />
          <SecondaryButton label="Başka cihaz bağla" small onPress={resetScanner} />
        </Panel>
      ) : scannedPayload && preview ? (
        <Panel gap={SPACING.md}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: RADIUS.md,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: c.goldSoft,
              }}
            >
              <Laptop size={21} color={c.gold} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AText weight="bold" style={{ fontSize: 15.5 }}>
                {preview.deviceLabel || 'Web Tarayıcı'}
              </AText>
              <AText weight="medium" muted style={{ fontSize: 12.5 }}>
                {auth.user.email} hesabıyla giriş istendi
              </AText>
            </View>
          </View>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              padding: 12,
              borderRadius: RADIUS.sm,
              backgroundColor: c.surface2,
            }}
          >
            <ShieldCheck size={16} color={c.gold} />
            <AText weight="medium" muted style={{ fontSize: 12, flex: 1, lineHeight: 17 }}>
              Onayladığında yalnızca senin seçtiğin bu web oturumu tek kullanımlık anahtarla açılır.
            </AText>
          </View>

          {error ? (
            <AText weight="semibold" style={{ fontSize: 12.5, color: c.neg }}>
              {error}
            </AText>
          ) : null}

          <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
            <View style={{ flex: 1 }}>
              <SecondaryButton label="Vazgeç" icon={<X size={15} color={c.text} />} onPress={resetScanner} />
            </View>
            <View style={{ flex: 1 }}>
              <GoldButton
                label={approving ? 'Onaylanıyor...' : 'Web Girişini Onayla'}
                loading={approving}
                onPress={handleApprove}
              />
            </View>
          </View>
        </Panel>
      ) : (
        <>
          <Panel gap={SPACING.md}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <QrCode size={17} color={c.gold} />
              <AText weight="bold" style={{ fontSize: 14.5 }}>
                Kamerayı Webdeki QR Koda Tut
              </AText>
            </View>

            {permission?.granted ? (
              <View
                style={{
                  height: 270,
                  borderRadius: RADIUS.lg,
                  overflow: 'hidden',
                  borderWidth: 1,
                  borderColor: c.goldBorder,
                  backgroundColor: '#000',
                  position: 'relative',
                }}
              >
                <CameraView
                  style={{ flex: 1 }}
                  facing="back"
                  barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                  onBarcodeScanned={handleBarcodeScanned}
                />
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <View
                    style={{
                      width: 170,
                      height: 170,
                      borderRadius: 18,
                      borderWidth: 2,
                      borderColor: c.gold,
                    }}
                  />
                </View>
              </View>
            ) : (
              <View style={{ gap: SPACING.sm, paddingVertical: 8 }}>
                <AText weight="medium" muted style={{ fontSize: 12.5, lineHeight: 18 }}>
                  QR kodu taramak için kamera izni gerekli. İstersen alttaki 8 haneli kodu yazarak da bağlanabilirsin.
                </AText>
                <SecondaryButton label="Kamera izni ver" small onPress={() => void requestPermission()} />
              </View>
            )}
          </Panel>

          <Panel gap={SPACING.md}>
            <AText weight="bold" style={{ fontSize: 14 }}>
              Veya Eşleştirme Kodunu Gir
            </AText>
            <Field
              label="Webdeki 8 haneli kod"
              value={manualCode}
              onChangeText={(t) => setManualCode(t.toUpperCase())}
              autoCapitalize="characters"
              placeholder="ör. ABCD-EFGH"
              leftIcon={<KeyRound size={16} color={c.muted} />}
            />
            {error ? (
              <AText weight="semibold" style={{ fontSize: 12.5, color: c.neg }}>
                {error}
              </AText>
            ) : null}
            <GoldButton
              label={loadingPreview ? 'Kontrol ediliyor...' : 'Kodu Doğrula'}
              loading={loadingPreview}
              onPress={handleManualLookup}
            />
          </Panel>
        </>
      )}
    </Screen>
  );
}
