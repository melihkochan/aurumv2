import { Cloud, CloudOff, FileText, Image as ImageIcon, Link2, RefreshCw } from 'lucide-react-native';
import React from 'react';
import { Pressable, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Panel } from '@/components/ui/Panel';
import { dayLabelTR } from '@/domain/dates';
import { documentCategoryMeta, formatFileSize, isImageDocument, isPdfDocument } from '@/domain/documents';
import type { Transaction, VaultDocument } from '@/domain/types';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

interface DocumentCardProps {
  doc: VaultDocument;
  today: string;
  linkedTx?: Transaction;
  onPress: () => void;
  compact?: boolean;
}

export function DocumentCard({ doc, today, linkedTx, onPress, compact = false }: DocumentCardProps) {
  const c = useColors();
  const catMeta = documentCategoryMeta(doc.category);
  const isPdf = isPdfDocument(doc.mimeType, doc.fileName);
  const isImg = isImageDocument(doc.mimeType, doc.fileName);
  const dateIso = doc.uploadedAt.slice(0, 10);

  const syncLabel =
    doc.syncStatus === 'synced'
      ? 'Bulut'
      : doc.syncStatus === 'uploading'
        ? 'Yükleniyor'
        : doc.syncStatus === 'error'
          ? 'Hata'
          : 'Yerel';
  const syncColor =
    doc.syncStatus === 'synced'
      ? c.pos
      : doc.syncStatus === 'uploading'
        ? c.gold
        : doc.syncStatus === 'error'
          ? c.neg
          : c.muted;

  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
      <Panel padding={compact ? 12 : SPACING.base} gap={10}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.md }}>
          <View
            style={{
              width: compact ? 38 : 42,
              height: compact ? 38 : 42,
              borderRadius: RADIUS.md,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: isPdf ? c.goldSoft : c.surface2,
              borderWidth: 1,
              borderColor: isPdf ? c.goldBorder : c.border,
            }}
          >
            {isImg && !isPdf ? (
              <ImageIcon size={18} color={c.pos} strokeWidth={1.8} />
            ) : (
              <FileText size={18} color={isPdf ? c.gold : c.muted} strokeWidth={1.8} />
            )}
          </View>

          <View style={{ flex: 1, gap: 2 }}>
            <AText weight="semibold" style={{ fontSize: 14.5 }} numberOfLines={1}>
              {doc.title}
            </AText>
            <AText weight="medium" muted style={{ fontSize: 12 }} numberOfLines={1}>
              {isPdf ? 'PDF' : isImg ? 'Görsel' : 'Dosya'} · {formatFileSize(doc.sizeBytes)} · {dayLabelTR(dateIso, today)}
            </AText>
          </View>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: RADIUS.pill,
              backgroundColor: c.surface2,
              borderWidth: 1,
              borderColor: c.border,
            }}
          >
            {doc.syncStatus === 'synced' ? (
              <Cloud size={11} color={syncColor} />
            ) : doc.syncStatus === 'uploading' ? (
              <RefreshCw size={11} color={syncColor} />
            ) : (
              <CloudOff size={11} color={syncColor} />
            )}
            <AText weight="semibold" style={{ fontSize: 10.5, color: syncColor }}>
              {syncLabel}
            </AText>
          </View>
        </View>

        {!compact ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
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
              <AText weight="semibold" style={{ fontSize: 11, color: c.gold }}>
                {catMeta.label}
              </AText>
            </View>

            {linkedTx ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1, justifyContent: 'flex-end' }}>
                <Link2 size={12} color={c.muted} />
                <AText weight="medium" muted style={{ fontSize: 11.5 }} numberOfLines={1}>
                  {linkedTx.note || 'Bağlı işlem'}
                </AText>
              </View>
            ) : (
              <AText weight="medium" muted style={{ fontSize: 11 }} numberOfLines={1}>
                {doc.fileName}
              </AText>
            )}
          </View>
        ) : null}
      </Panel>
    </Pressable>
  );
}
