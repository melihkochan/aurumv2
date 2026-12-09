import { FileText, Lock, Plus, Search } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { DocumentCard } from '@/components/documents/DocumentCard';
import { Chip, ChipRow, Field, Segmented } from '@/components/ui/Controls';
import { DocumentHeader } from '@/components/ui/PageHeader';
import { EmptyCard, GoldButton, SecondaryButton } from '@/components/ui/Parts';
import { Panel } from '@/components/ui/Panel';
import { PinLockGate } from '@/components/ui/PinLockGate';
import { Screen, SectionTitle } from '@/components/ui/Screen';
import { todayISO } from '@/domain/dates';
import { DOCUMENT_CATEGORIES, filterDocuments, type DocumentFileFilter } from '@/domain/documents';
import type { DocumentCategory } from '@/domain/types';
import { getLocalVaultPinHash, saveLocalVaultPinHash } from '@/lib/vaultLock';
import { useAurum } from '@/store/useAurum';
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
  const openUpload = useUi((s) => s.openDocumentUpload);
  const openPreview = useUi((s) => s.openDocumentPreview);
  const showToast = useUi((s) => s.showToast);
  const today = todayISO();

  const [localPinHash, setLocalPinHash] = useState<string | null>(null);
  const [lockReady, setLockReady] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [changingPin, setChangingPin] = useState(false);

  useEffect(() => {
    let alive = true;
    void getLocalVaultPinHash().then((saved) => {
      if (!alive) return;
      const resolved = remotePinHash || saved;
      setLocalPinHash(resolved ?? null);
      if (remotePinHash && remotePinHash !== saved) {
        void saveLocalVaultPinHash(remotePinHash);
      }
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
        <PinLockGate
          mode={isSetup ? 'setup' : 'unlock'}
          title={isSetup ? (activePinHash ? 'Yeni Kasa PIN Kodu Belirle' : 'Belge Kasasını Şifrele') : 'Belge Kasası Kilitli'}
          subtitle={
            isSetup
              ? 'Belgelerin ve eklerin web ile telefon arasında senkronize 6 haneli PIN ile korunur.'
              : `${documents.length} kayıtlı belge korunuyor. Açmak için 6 haneli PIN kodunu gir veya Face ID kullan.`
          }
          onUnlocked={(digest) => {
            setLocalPinHash(digest);
            if (isSetup) showToast('Belge kasası şifresi kaydedildi.');
            setChangingPin(false);
            setUnlocked(true);
          }}
          onCancel={changingPin ? () => setChangingPin(false) : undefined}
        />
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
