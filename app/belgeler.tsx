import { FileText, Plus, Search } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { DocumentCard } from '@/components/documents/DocumentCard';
import { Chip, ChipRow, Field, Segmented } from '@/components/ui/Controls';
import { DocumentHeader } from '@/components/ui/PageHeader';
import { EmptyCard, GoldButton, SecondaryButton } from '@/components/ui/Parts';
import { Screen, SectionTitle } from '@/components/ui/Screen';
import { todayISO } from '@/domain/dates';
import { DOCUMENT_CATEGORIES, filterDocuments, type DocumentFileFilter } from '@/domain/documents';
import type { DocumentCategory } from '@/domain/types';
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
  const openUpload = useUi((s) => s.openDocumentUpload);
  const openPreview = useUi((s) => s.openDocumentPreview);
  const today = todayISO();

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

  return (
    <Screen
      tabs={false}
      header={
        <DocumentHeader
          title="Belge Kasası"
          countLabel={documents.length ? `${documents.length} kayıtlı belge` : 'Bordro, fiş ve sözleşmeler'}
          onUpload={() => openUpload()}
        />
      }
    >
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
