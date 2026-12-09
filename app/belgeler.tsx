import { FileText, Fingerprint, Lock, Plus, Search, ShieldCheck, Unlock } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { DocumentCard } from '@/components/documents/DocumentCard';
import { Chip, ChipRow, Field, Segmented } from '@/components/ui/Controls';
import { DocumentHeader } from '@/components/ui/PageHeader';
import { EmptyCard, GoldButton, SecondaryButton } from '@/components/ui/Parts';
import { Panel } from '@/components/ui/Panel';
import { Screen, SectionTitle } from '@/components/ui/Screen';
import { todayISO } from '@/domain/dates';
import { DOCUMENT_CATEGORIES, filterDocuments, type DocumentFileFilter } from '@/domain/documents';
import type { DocumentCategory } from '@/domain/types';
import {
  authenticateBiometrics,
  canUseBiometrics,
  getLocalVaultPinHash,
  saveLocalVaultPinHash,
  sha256Hex,
} from '@/lib/vaultLock';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

const PAGE_SIZE = 20;

export default function BelgelerScreen() {
  const c = useColors();
  const documents = useAurum((s) => s.documents);
  const transactions = useAurum((s) => s.transactions);
  const remotePinHash = useAurum((s) => s.profile.vaultPinHash);
  const setVaultPinHash = useAurum((s) => s.setVaultPinHash);
  const openUpload = useUi((s) => s.openDocumentUpload);
  const openPreview = useUi((s) => s.openDocumentPreview);
  const showToast = useUi((s) => s.showToast);
  const today = todayISO();

  const [localPinHash, setLocalPinHash] = useState<string | null>(null);
  const [lockReady, setLockReady] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [pinEntry, setPinEntry] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinErr, setPinErr] = useState('');
  const [changingPin, setChangingPin] = useState(false);

  useEffect(() => {
    let alive = true;
    void Promise.all([getLocalVaultPinHash(), canUseBiometrics()]).then(([saved, bio]) => {
      if (!alive) return;
      const resolved = remotePinHash || saved;
      setLocalPinHash(resolved ?? null);
      if (remotePinHash && remotePinHash !== saved) {
        void saveLocalVaultPinHash(remotePinHash);
      }
      setBiometricAvailable(bio);
      setLockReady(true);
    });
    return () => {
      alive = false;
    };
  }, [remotePinHash]);

  const activePinHash = remotePinHash || localPinHash;

  const [query, setQuery] = useState('');
  const [fileType, setFileType] = useState<DocumentFileFilter>('all');
  const [category, setCategory] = useState<DocumentCategory | 'all'>('all');
  const [limit, setLimit] = useState(PAGE_SIZE);

  const filtered = useMemo(
    () => filterDocuments(documents, { query, category, fileType }),
    [documents, query, category, fileType],
  );

  const visibleDocs = filtered.slice(0, limit);
  const hasMore = filtered.length > limit;

  const handleSetupPin = async () => {
    setPinErr('');
    if (!/^\d{6}$/.test(pinEntry)) {
      setPinErr('PIN tam olarak 6 rakamdan oluşmalı.');
      return;
    }
    if (pinEntry !== pinConfirm) {
      setPinErr('İki PIN birbirini tutmuyor.');
      return;
    }
    const digest = sha256Hex(pinEntry);
    await saveLocalVaultPinHash(digest);
    setLocalPinHash(digest);
    setVaultPinHash(digest);
    aurumStore.getState().setVaultPinHash(digest);
    setPinEntry('');
    setPinConfirm('');
    setChangingPin(false);
    setUnlocked(true);
    showToast('Belge kasası şifresi kaydedildi.');
  };

  const handleUnlockWithPin = async () => {
    setPinErr('');
    if (!/^\d{6}$/.test(pinEntry)) {
      setPinErr('6 haneli kasa PIN kodunu gir.');
      return;
    }
    const digest = sha256Hex(pinEntry);
    if (digest !== activePinHash) {
      setPinErr('PIN hatalı. Tekrar dene.');
      return;
    }
    setPinEntry('');
    setUnlocked(true);
  };

  const handleBiometricUnlock = async () => {
    setPinErr('');
    const ok = await authenticateBiometrics();
    if (ok) {
      setPinEntry('');
      setUnlocked(true);
    } else {
      setPinErr('Biyometrik doğrulama tamamlanamadı.');
    }
  };

  if (!lockReady) {
    return (
      <Screen
        tabs={false}
        header={<DocumentHeader title="Belge Kasası" countLabel="Güvenli kasa hazırlanıyor…" onUpload={() => {}} />}
      >
        <Panel>
          <Text style={{ color: c.muted, fontSize: 13, textAlign: 'center', paddingVertical: 20 }}>
            Kasa kilidi kontrol ediliyor…
          </Text>
        </Panel>
      </Screen>
    );
  }

  if (!unlocked || changingPin) {
    const isSetup = !activePinHash || changingPin;
    return (
      <Screen
        tabs={false}
        header={
          <DocumentHeader
            title="Şifreli Belge Kasası"
            countLabel={isSetup ? '6 haneli PIN belirle' : 'Kasa kilitli · Face ID veya PIN'}
            onUpload={() => {}}
          />
        }
      >
        <Panel>
          <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8 }}>
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: 20,
                backgroundColor: c.goldSoft,
                borderWidth: 1,
                borderColor: c.goldBorder,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {isSetup ? <ShieldCheck size={26} color={c.gold} /> : <Lock size={26} color={c.gold} />}
            </View>
            <Text style={{ color: c.text, fontSize: 17, fontWeight: '700', textAlign: 'center' }}>
              {isSetup
                ? activePinHash
                  ? 'Yeni Kasa PIN Kodu Belirle'
                  : 'Belge Kasasını Şifrele'
                : 'Belge Kasası Kilitli'}
            </Text>
            <Text style={{ color: c.muted, fontSize: 12.5, textAlign: 'center', lineHeight: 18 }}>
              {isSetup
                ? 'Belgelerin ve eklerin web ile telefon arasında senkronize 6 haneli PIN ile korunur.'
                : `${documents.length} kayıtlı belge korunuyor. Açmak için 6 haneli PIN kodunu gir veya biyometrik doğrulama kullan.`}
            </Text>
          </View>

          <View style={{ gap: 10, marginTop: 14 }}>
            <TextInput
              value={pinEntry}
              onChangeText={(txt) => setPinEntry(txt.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={6}
              placeholder="6 haneli PIN (••••••)"
              placeholderTextColor={c.muted}
              style={{
                backgroundColor: c.surface2,
                color: c.text,
                borderWidth: 1,
                borderColor: c.border,
                borderRadius: RADIUS.md,
                paddingHorizontal: 14,
                paddingVertical: 12,
                fontSize: 18,
                fontWeight: '700',
                letterSpacing: 6,
                textAlign: 'center',
              }}
            />
            {isSetup ? (
              <TextInput
                value={pinConfirm}
                onChangeText={(txt) => setPinConfirm(txt.replace(/\D/g, '').slice(0, 6))}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                placeholder="PIN Tekrar"
                placeholderTextColor={c.muted}
                style={{
                  backgroundColor: c.surface2,
                  color: c.text,
                  borderWidth: 1,
                  borderColor: c.border,
                  borderRadius: RADIUS.md,
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  fontSize: 18,
                  fontWeight: '700',
                  letterSpacing: 6,
                  textAlign: 'center',
                }}
              />
            ) : null}

            {pinErr ? (
              <Text style={{ color: c.neg, fontSize: 12, fontWeight: '600', textAlign: 'center' }}>{pinErr}</Text>
            ) : null}

            <GoldButton
              label={isSetup ? 'PIN Kaydet ve Aç' : 'Kilidi Aç'}
              icon={<Unlock size={16} color={c.onGold} />}
              onPress={() => (isSetup ? void handleSetupPin() : void handleUnlockWithPin())}
            />

            {!isSetup && biometricAvailable ? (
              <SecondaryButton
                label="Face ID / Touch ID ile Aç"
                icon={<Fingerprint size={16} color={c.gold} />}
                onPress={() => void handleBiometricUnlock()}
              />
            ) : null}

            {changingPin ? (
              <SecondaryButton label="Vazgeç" onPress={() => setChangingPin(false)} />
            ) : null}
          </View>
        </Panel>
      </Screen>
    );
  }

  return (
    <Screen
      tabs={false}
      header={
        <DocumentHeader
          title="Belge Kasası"
          countLabel={documents.length ? `${documents.length} kayıtlı belge · Açık` : 'Bordro, fiş ve sözleşmeler'}
          onUpload={() => openUpload()}
        />
      }
    >
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
        <Pressable
          onPress={() => {
            setPinEntry('');
            setPinConfirm('');
            setPinErr('');
            setChangingPin(true);
          }}
          style={{
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderRadius: RADIUS.pill,
            backgroundColor: c.surface2,
            borderWidth: 1,
            borderColor: c.border,
          }}
        >
          <Text style={{ color: c.muted, fontSize: 12, fontWeight: '600' }}>PIN Değiştir</Text>
        </Pressable>
        <Pressable
          onPress={() => setUnlocked(false)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderRadius: RADIUS.pill,
            backgroundColor: c.goldSoft,
            borderWidth: 1,
            borderColor: c.goldBorder,
          }}
        >
          <Lock size={13} color={c.gold} />
          <Text style={{ color: c.gold, fontSize: 12, fontWeight: '700' }}>Kasayı Kilitle</Text>
        </Pressable>
      </View>
      <Field
        value={query}
        onChangeText={setQuery}
        placeholder="Belge adı, dosya veya kategori ara…"
        leftIcon={<Search size={16} color={c.muted} />}
      />

      <Segmented
        options={[
          { key: 'all', label: 'Tümü' },
          { key: 'pdf', label: 'PDF' },
          { key: 'image', label: 'Görsel' },
        ]}
        value={fileType}
        onChange={setFileType}
      />

      <ChipRow scroll>
        <Chip label={`Tümü (${documents.length})`} active={category === 'all'} onPress={() => setCategory('all')} />
        {DOCUMENT_CATEGORIES.map((cat) => (
          <Chip key={cat.key} label={cat.short} active={category === cat.key} onPress={() => setCategory(cat.key)} />
        ))}
      </ChipRow>

      {filtered.length === 0 ? (
        <EmptyCard
          icon={
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: RADIUS.lg,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: c.goldSoft,
                borderWidth: 1,
                borderColor: c.goldBorder,
              }}
            >
              <FileText size={22} color={c.gold} />
            </View>
          }
          title={documents.length === 0 ? 'Belge kasan henüz boş' : 'Eşleşen belge yok'}
          text={
            documents.length === 0
              ? 'Maaş bordronu PDF olarak ekle, market fişlerini çek ya da kira sözleşmeni işlemle eşleştir.'
              : 'Arama terimini, dosya türünü veya kategori filtresini değiştirip tekrar dene.'
          }
        >
          {documents.length === 0 ? (
            <GoldButton
              label="Yeni Belge / Bordro Yükle"
              icon={<Plus size={16} color={c.onGold} />}
              onPress={() => openUpload()}
            />
          ) : null}
        </EmptyCard>
      ) : (
        <View style={{ gap: SPACING.md }}>
          <SectionTitle
            title={query || category !== 'all' || fileType !== 'all' ? `Sonuçlar (${filtered.length})` : 'Son Belgeler'}
          />
          <View style={{ gap: SPACING.md }}>
            {visibleDocs.map((doc) => {
              const linkedTx = doc.transactionId
                ? transactions.find((t) => t.id === doc.transactionId)
                : undefined;
              return (
                <DocumentCard
                  key={doc.id}
                  doc={doc}
                  today={today}
                  linkedTx={linkedTx}
                  onPress={() => openPreview(doc.id)}
                />
              );
            })}
          </View>
          {hasMore ? (
            <SecondaryButton
              label={`Daha fazla göster (${filtered.length - visibleDocs.length} kalan)`}
              small
              onPress={() => setLimit((n) => n + PAGE_SIZE)}
            />
          ) : null}
        </View>
      )}
    </Screen>
  );
}
