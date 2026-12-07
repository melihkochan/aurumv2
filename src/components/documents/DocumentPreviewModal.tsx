import { Download, Edit3, FileText, Maximize2, RefreshCw, Share2, Trash2 } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Field } from '@/components/ui/Controls';
import { Panel } from '@/components/ui/Panel';
import { GoldButton, SecondaryButton } from '@/components/ui/Parts';
import { Sheet } from '@/components/ui/Sheet';
import { formatDateTR } from '@/domain/dates';
import { documentCategoryMeta, formatFileSize, isImageDocument, isPdfDocument } from '@/domain/documents';
import { shareOrDownloadFile } from '@/lib/documentPicker';
import { deleteLocalVaultFile, resolveLocalPreviewUri } from '@/lib/fileStorage';
import { deletePrivateDocument, getSignedDocumentUrl, retryDocumentUpload } from '@/lib/supabase/storage';
import { success, tap } from '@/lib/haptics';
import { useAuth } from '@/store/useAuth';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';
import { ImageViewerModal } from './ImageViewerModal';
import { PdfViewerModal } from './PdfViewerModal';

export function DocumentPreviewModal() {
  const c = useColors();
  const docId = useUi((s) => s.previewDocumentId);
  const close = useUi((s) => s.closeDocumentPreview);
  const doc = useAurum((s) => s.documents.find((d) => d.id === docId));
  const linkedTx = useAurum((s) => (doc?.transactionId ? s.transactions.find((t) => t.id === doc.transactionId) : undefined));
  const user = useAuth((s) => s.user);

  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [fullScreenOpen, setFullScreenOpen] = useState(false);

  const loadPreview = async (cancelledRef: { current: boolean }, setRevoke: (fn?: () => void) => void) => {
    if (!doc) {
      setPreviewUri(null);
      return;
    }
    setLoading(true);
    try {
      const local = await resolveLocalPreviewUri(doc.localUri);
      if (!cancelledRef.current && local.uri) {
        setRevoke(local.revoke);
        setPreviewUri(local.uri);
        setLoading(false);
        return;
      }
      if (doc.storagePath) {
        const signed = await getSignedDocumentUrl(doc.storagePath, user?.id);
        if (!cancelledRef.current) {
          setPreviewUri(signed);
          setLoading(false);
          return;
        }
      }
      if (!cancelledRef.current) {
        setPreviewUri(null);
        setLoading(false);
      }
    } catch (err) {
      if (!cancelledRef.current) {
        setError(err instanceof Error ? err.message : 'Önizleme hazırlanamadı.');
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    setRenaming(false);
    setConfirmDelete(false);
    setFullScreenOpen(false);
    setError(null);
    setTitleInput(doc?.title ?? '');

    const cancelledRef = { current: false };
    let revokeFn: (() => void) | undefined;
    void loadPreview(cancelledRef, (fn) => {
      revokeFn = fn;
    });

    return () => {
      cancelledRef.current = true;
      revokeFn?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.id, doc?.localUri, doc?.storagePath]);

  if (!doc) {
    return (
      <Sheet visible={Boolean(docId)} title="Belge önizleme" onClose={close}>
        <AText weight="medium" muted style={{ fontSize: 13 }}>
          Belge bulunamadı.
        </AText>
      </Sheet>
    );
  }

  const catMeta = documentCategoryMeta(doc.category);
  const isPdf = isPdfDocument(doc.mimeType, doc.fileName);
  const isImg = isImageDocument(doc.mimeType, doc.fileName);

  const handleRename = () => {
    const clean = titleInput.trim();
    if (!clean) return;
    aurumStore.getState().updateDocument(doc.id, { title: clean });
    success();
    setRenaming(false);
  };

  const handleShareOrDownload = async () => {
    setError(null);
    try {
      if (!previewUri) {
        setError('Bu örnek belge kaydı yalnızca metadata içerir; gerçek dosya yüklendiğinde indirilebilir.');
        return;
      }
      await shareOrDownloadFile(previewUri, doc.fileName, doc.mimeType);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dosya indirilemedi.');
    }
  };

  const handleRetrySync = async () => {
    if (!user) {
      setError('Bulut yüklemesini tekrar denemek için Aurum Bulut hesabına giriş yapmalısın.');
      return;
    }
    setRetrying(true);
    setError(null);
    const ok = await retryDocumentUpload(doc.id, user.id);
    setRetrying(false);
    if (!ok) {
      setError('Bulut yüklemesi yeniden denenirken hata oluştu.');
    } else {
      success();
    }
  };

  const handleDelete = async () => {
    tap();
    if (doc.localUri) await deleteLocalVaultFile(doc.localUri);
    if (doc.storagePath) {
      try {
        await deletePrivateDocument(doc.storagePath, user?.id);
      } catch {
        // Yerel silmeyi engelleme
      }
    }
    aurumStore.getState().deleteDocument(doc.id);
    close();
  };

  return (
    <>
      <Sheet visible={Boolean(docId) && !fullScreenOpen} title={doc.title} onClose={close}>
        {/* Metadata Özeti */}
        <Panel gap={6}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <View
              style={{
                paddingHorizontal: 10,
                paddingVertical: 3,
                borderRadius: RADIUS.pill,
                backgroundColor: c.goldSoft,
                borderWidth: 1,
                borderColor: c.goldBorder,
              }}
            >
              <AText weight="semibold" style={{ fontSize: 11.5, color: c.gold }}>
                {catMeta.label}
              </AText>
            </View>
            <AText weight="medium" muted style={{ fontSize: 12 }}>
              {formatFileSize(doc.sizeBytes)} · {formatDateTR(doc.uploadedAt.slice(0, 10))}
            </AText>
          </View>
          <AText weight="medium" muted style={{ fontSize: 12 }} numberOfLines={1}>
            Dosya: {doc.fileName}
          </AText>
          {linkedTx ? (
            <AText weight="semibold" style={{ fontSize: 12.5, color: c.gold }}>
              İlişkili işlem: {linkedTx.note || 'İşlem'} ({formatDateTR(linkedTx.occurredOn)})
            </AText>
          ) : null}
          {doc.uploadError ? (
            <AText weight="medium" style={{ fontSize: 12, color: c.neg }}>
              Son yükleme hatası: {doc.uploadError}
            </AText>
          ) : null}
        </Panel>

        {doc.syncStatus === 'error' ? (
          <GoldButton
            label="Bulut Yüklemeyi Tekrar Dene"
            small
            variant="soft"
            loading={retrying}
            icon={<RefreshCw size={14} color={c.gold} />}
            onPress={handleRetrySync}
          />
        ) : null}

        {/* Önizleme Alanı */}
        <Panel padding={12} gap={10}>
          {loading ? (
            <View style={{ height: 180, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <ActivityIndicator color={c.gold} />
              <AText weight="medium" muted style={{ fontSize: 12.5 }}>
                Güvenli önizleme yükleniyor…
              </AText>
            </View>
          ) : previewUri && isImg && !isPdf ? (
            <View style={{ gap: 10 }}>
              <Image
                source={{ uri: previewUri }}
                resizeMode="contain"
                style={{ width: '100%', height: 240, borderRadius: RADIUS.md, backgroundColor: c.surface2 }}
              />
              <GoldButton
                label="Tam Ekran Yakınlaştır"
                small
                variant="soft"
                icon={<Maximize2 size={14} color={c.gold} />}
                onPress={() => setFullScreenOpen(true)}
              />
            </View>
          ) : (
            <View style={{ alignItems: 'center', paddingVertical: 20, gap: 10 }}>
              <View
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: RADIUS.lg,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: c.goldSoft,
                  borderWidth: 1,
                  borderColor: c.goldBorder,
                }}
              >
                <FileText size={23} color={c.gold} />
              </View>
              <AText weight="semibold" style={{ fontSize: 14, textAlign: 'center' }}>
                {previewUri ? 'PDF Belgesi Hazır' : 'Önizleme dosyası henüz yüklenmedi'}
              </AText>
              <AText weight="medium" muted style={{ fontSize: 12, textAlign: 'center', maxWidth: 260 }}>
                {previewUri
                  ? 'Tam ekran PDF görüntüleyicide sayfa, yakınlaştırma ve indirme seçenekleriyle açabilirsin.'
                  : 'Bu kayıt örnek metadata olarak oluşturuldu. Gerçek PDF veya görsel yüklediğinde burada tam önizleme açılır.'}
              </AText>
              {previewUri ? (
                <GoldButton
                  label="Tam Ekran PDF Görüntüle"
                  small
                  variant="soft"
                  icon={<Maximize2 size={14} color={c.gold} />}
                  onPress={() => setFullScreenOpen(true)}
                />
              ) : null}
            </View>
          )}
        </Panel>

        {renaming ? (
          <Panel gap={10}>
            <Field label="Yeni belge adı" value={titleInput} onChangeText={setTitleInput} placeholder="Belge başlığı" />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <SecondaryButton label="Vazgeç" small onPress={() => setRenaming(false)} />
              </View>
              <View style={{ flex: 1 }}>
                <GoldButton label="Kaydet" small onPress={handleRename} />
              </View>
            </View>
          </Panel>
        ) : null}

        {error ? (
          <AText weight="medium" style={{ fontSize: 12.5, color: c.neg }}>
            {error}
          </AText>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <SecondaryButton
              label="Yeniden adlandır"
              small
              icon={<Edit3 size={14} color={c.text} />}
              onPress={() => setRenaming((v) => !v)}
            />
          </View>
          <View style={{ flex: 1 }}>
            <GoldButton
              label={Platform.OS === 'web' ? 'İndir' : 'Paylaş'}
              small
              variant="soft"
              icon={Platform.OS === 'web' ? <Download size={14} color={c.gold} /> : <Share2 size={14} color={c.gold} />}
              onPress={handleShareOrDownload}
            />
          </View>
        </View>

        {linkedTx ? (
          <SecondaryButton
            label="İşlem bağlantısını kaldır"
            small
            onPress={() => {
              aurumStore.getState().detachDocumentFromTransaction(doc.id);
              success();
            }}
          />
        ) : null}

        {confirmDelete ? (
          <Panel gap={10} style={{ borderColor: c.neg }}>
            <AText weight="semibold" style={{ fontSize: 13, color: c.neg }}>
              Bu belge kalıcı olarak silinecek. Emin misin?
            </AText>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <SecondaryButton label="Vazgeç" small onPress={() => setConfirmDelete(false)} />
              </View>
              <View style={{ flex: 1 }}>
                <GoldButton label="Evet, sil" small variant="danger" onPress={handleDelete} />
              </View>
            </View>
          </Panel>
        ) : (
          <GoldButton
            label="Belgeyi sil"
            variant="danger"
            icon={<Trash2 size={15} color={c.neg} />}
            onPress={() => setConfirmDelete(true)}
          />
        )}
      </Sheet>

      {isImg && !isPdf ? (
        <ImageViewerModal
          visible={fullScreenOpen}
          uri={previewUri}
          title={doc.title}
          onClose={() => setFullScreenOpen(false)}
          onDownload={handleShareOrDownload}
        />
      ) : (
        <PdfViewerModal
          visible={fullScreenOpen}
          uri={previewUri}
          title={doc.title}
          fileName={doc.fileName}
          mimeType={doc.mimeType}
          sizeBytes={doc.sizeBytes}
          onClose={() => setFullScreenOpen(false)}
          onDownload={handleShareOrDownload}
        />
      )}
    </>
  );
}
