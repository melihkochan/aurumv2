import { File as ExpoFsFile } from 'expo-file-system';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Share2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AText } from '@/components/ui/AText';
import { GoldButton, IconButton, SecondaryButton } from '@/components/ui/Parts';
import { formatFileSize } from '@/domain/documents';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

interface PdfViewerModalProps {
  visible: boolean;
  uri: string | null;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  onClose: () => void;
  onDownload: () => void;
  onRetryLoad?: () => void;
}

const LARGE_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

export function PdfViewerModal({
  visible,
  uri,
  title,
  fileName,
  mimeType,
  sizeBytes,
  onClose,
  onDownload,
  onRetryLoad,
}: PdfViewerModalProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(1);
  const [zoomPct, setZoomPct] = useState(100);
  const [inlineEmbed, setInlineEmbed] = useState(false);
  const [nativeOpening, setNativeOpening] = useState(false);
  const [viewerError, setViewerError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setPage(1);
    setZoomPct(100);
    setInlineEmbed(false);
    setViewerError(null);
  }, [visible, uri]);

  const isLargePdf = sizeBytes > LARGE_PDF_BYTES;

  const handleOpenNative = async () => {
    if (!uri) return;
    setViewerError(null);
    setNativeOpening(true);
    try {
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined') window.open(uri, '_blank', 'noopener,noreferrer');
      } else {
        const f = new ExpoFsFile(uri);
        if (await ExpoFsFile.canPreview(f)) {
          await ExpoFsFile.preview(f, { title, mimeType });
        } else {
          onDownload();
        }
      }
    } catch (err) {
      setViewerError(err instanceof Error ? err.message : 'PDF görüntüleyici açılamadı.');
    } finally {
      setNativeOpening(false);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#0A0B0D' }}>
        {/* Üst Araç Çubuğu */}
        <View
          style={{
            paddingTop: insets.top + 10,
            paddingBottom: 12,
            paddingHorizontal: SPACING.lg,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            borderBottomWidth: 1,
            borderBottomColor: c.border,
            backgroundColor: '#101113',
          }}
        >
          <View style={{ flex: 1, gap: 1 }}>
            <AText weight="bold" style={{ fontSize: 15, color: '#F3F1EB' }} numberOfLines={1}>
              {title}
            </AText>
            <AText weight="medium" style={{ fontSize: 11.5, color: '#92939A' }} numberOfLines={1}>
              {fileName} · {formatFileSize(sizeBytes)}
            </AText>
          </View>
          <IconButton accessibilityLabel="İndir veya paylaş" onPress={onDownload}>
            {Platform.OS === 'web' ? <Download size={16} color={c.gold} /> : <Share2 size={16} color={c.gold} />}
          </IconButton>
          <IconButton accessibilityLabel="PDF görüntüleyiciyi kapat" onPress={onClose}>
            <X size={16} color="#F3F1EB" />
          </IconButton>
        </View>

        {/* Büyük PDF Güvenli Uyarı */}
        {isLargePdf ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingHorizontal: SPACING.lg,
              paddingVertical: 10,
              backgroundColor: 'rgba(217,160,91,0.14)',
              borderBottomWidth: 1,
              borderBottomColor: 'rgba(217,160,91,0.28)',
            }}
          >
            <AlertTriangle size={15} color="#D9A05B" />
            <AText weight="medium" style={{ fontSize: 12, color: '#F3F1EB', flex: 1 }}>
              Büyük boyutlu PDF ({formatFileSize(sizeBytes)}). Bellek dostu akış modu aktif.
            </AText>
          </View>
        ) : null}

        {/* Ana Görüntüleme Alanı */}
        <View style={{ flex: 1, padding: SPACING.lg, justifyContent: 'center' }}>
          {!uri ? (
            <View style={{ alignItems: 'center', gap: 12 }}>
              <AlertTriangle size={28} color={c.neg} />
              <AText weight="bold" style={{ fontSize: 15, color: '#F3F1EB' }}>
                PDF kaynağı yüklenemedi
              </AText>
              <AText weight="medium" style={{ fontSize: 12.5, color: '#92939A', textAlign: 'center', maxWidth: 280 }}>
                Dosya cihazda bulunamadı veya bağlantı süresi doldu.
              </AText>
              {onRetryLoad ? <GoldButton label="Tekrar Dene" small onPress={onRetryLoad} /> : null}
            </View>
          ) : viewerError ? (
            <View style={{ alignItems: 'center', gap: 12 }}>
              <AlertTriangle size={28} color={c.neg} />
              <AText weight="semibold" style={{ fontSize: 14, color: c.neg, textAlign: 'center' }}>
                {viewerError}
              </AText>
              <GoldButton label="Tekrar Dene" small onPress={handleOpenNative} />
            </View>
          ) : Platform.OS === 'web' && inlineEmbed ? (
            <View
              style={{
                flex: 1,
                borderRadius: RADIUS.lg,
                overflow: 'hidden',
                borderWidth: 1,
                borderColor: c.border,
                backgroundColor: '#191A1D',
              }}
            >
              {React.createElement('iframe', {
                src: `${uri}#page=${page}&zoom=${zoomPct}`,
                title,
                style: { width: '100%', height: '100%', border: 'none' },
              })}
            </View>
          ) : (
            <View
              style={{
                alignItems: 'center',
                padding: 24,
                borderRadius: RADIUS.xl,
                backgroundColor: '#191A1D',
                borderWidth: 1,
                borderColor: c.border,
                gap: 14,
              }}
            >
              <View
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: RADIUS.lg,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: c.goldSoft,
                  borderWidth: 1,
                  borderColor: c.goldBorder,
                }}
              >
                {nativeOpening ? <ActivityIndicator color={c.gold} /> : <FileText size={28} color={c.gold} />}
              </View>
              <View style={{ alignItems: 'center', gap: 4 }}>
                <AText weight="bold" style={{ fontSize: 16, color: '#F3F1EB', textAlign: 'center' }}>
                  {title}
                </AText>
                <AText weight="medium" style={{ fontSize: 12.5, color: '#92939A', textAlign: 'center' }}>
                  Sayfa {page} · Ölçek %{zoomPct} · {formatFileSize(sizeBytes)}
                </AText>
              </View>
              <View style={{ width: '100%', gap: 10 }}>
                <GoldButton
                  label={Platform.OS === 'web' ? 'Yeni Sekmede Tam PDF Aç' : 'Yerel PDF Görüntüleyicide Aç'}
                  icon={<ExternalLink size={15} color={c.onGold} />}
                  onPress={handleOpenNative}
                  loading={nativeOpening}
                />
                {Platform.OS === 'web' ? (
                  <SecondaryButton
                    label="Sayfa İçi Önizlemeyi Aç"
                    small
                    onPress={() => setInlineEmbed(true)}
                  />
                ) : null}
                <SecondaryButton
                  label={Platform.OS === 'web' ? 'Cihaza İndir' : 'Paylaş'}
                  small
                  icon={<Download size={14} color="#F3F1EB" />}
                  onPress={onDownload}
                />
              </View>
            </View>
          )}
        </View>

        {/* Alt Sayfa & Yakınlaştırma Kontrol Çubuğu */}
        <View
          style={{
            paddingBottom: Math.max(insets.bottom, 14) + 6,
            paddingTop: 10,
            paddingHorizontal: SPACING.lg,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTopWidth: 1,
            borderTopColor: c.border,
            backgroundColor: '#101113',
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <IconButton
              accessibilityLabel="Önceki sayfa"
              size={34}
              onPress={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={16} color="#F3F1EB" />
            </IconButton>
            <AText weight="semibold" tabular style={{ fontSize: 12.5, color: '#F3F1EB' }}>
              Sayfa {page}
            </AText>
            <IconButton accessibilityLabel="Sonraki sayfa" size={34} onPress={() => setPage((p) => p + 1)}>
              <ChevronRight size={16} color="#F3F1EB" />
            </IconButton>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <IconButton
              accessibilityLabel="PDF uzaklaştır"
              size={34}
              onPress={() => setZoomPct((z) => Math.max(75, z - 25))}
            >
              <ZoomOut size={15} color="#F3F1EB" />
            </IconButton>
            <AText weight="semibold" tabular style={{ fontSize: 12.5, color: c.gold }}>
              %{zoomPct}
            </AText>
            <IconButton
              accessibilityLabel="PDF yakınlaştır"
              size={34}
              onPress={() => setZoomPct((z) => Math.min(200, z + 25))}
            >
              <ZoomIn size={15} color="#F3F1EB" />
            </IconButton>
          </View>
        </View>
      </View>
    </Modal>
  );
}
