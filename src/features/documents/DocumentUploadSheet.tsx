import { Camera, FileText, Image as ImageIcon, ShieldCheck, Upload } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Chip, ChipRow, Field, FieldLabel } from '@/components/ui/Controls';
import { Panel } from '@/components/ui/Panel';
import { GoldButton, ProgressBar, SecondaryButton } from '@/components/ui/Parts';
import { Sheet } from '@/components/ui/Sheet';
import {
  DOCUMENT_CATEGORIES,
  formatFileSize,
  hasDuplicateDocument,
  validateDocumentFile,
} from '@/domain/documents';
import type { DocumentCategory } from '@/domain/types';
import {
  captureImageWithCamera,
  pickDocumentFromDevice,
  pickImageFromGallery,
  type PickedDocumentAsset,
} from '@/lib/documentPicker';
import { saveBinaryToLocalVault } from '@/lib/fileStorage';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { uploadPrivateDocument } from '@/lib/supabase/storage';
import { success, tap } from '@/lib/haptics';
import { uid } from '@/store/createAurumStore';
import { useAuth } from '@/store/useAuth';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

export function DocumentUploadSheet() {
  const c = useColors();
  const visible = useUi((s) => s.sheet) === 'doc-upload';
  const ctx = useUi((s) => s.uploadContext);
  const close = useUi((s) => s.close);

  const documents = useAurum((s) => s.documents);
  const transactions = useAurum((s) => s.transactions);
  const user = useAuth((s) => s.user);

  const [picked, setPicked] = useState<PickedDocumentAsset | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('receipt');
  const [transactionId, setTransactionId] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!visible) return;
    setPicked(null);
    setTitle(ctx?.defaultTitle ?? '');
    setCategory(ctx?.defaultCategory ?? 'receipt');
    setTransactionId(ctx?.transactionId);
    setUploading(false);
    setProgress(0);
    setError('');
    abortRef.current = null;
  }, [visible, ctx]);

  const applyPicked = (asset: PickedDocumentAsset | null) => {
    if (!asset) return;
    const validation = validateDocumentFile({
      fileName: asset.fileName,
      mimeType: asset.mimeType,
      sizeBytes: asset.sizeBytes,
    });
    if (!validation.valid) {
      setError(validation.error ?? 'Geçersiz dosya.');
      return;
    }
    setError('');
    setPicked(asset);
    if (!title.trim()) {
      const base = asset.fileName.replace(/\.[^.]+$/, '');
      setTitle(base || 'Yeni Belge');
    }
  };

  const handlePickPdf = async () => {
    tap();
    setError('');
    try {
      applyPicked(await pickDocumentFromDevice());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Belge seçilemedi.');
    }
  };

  const handlePickGallery = async () => {
    tap();
    setError('');
    try {
      applyPicked(await pickImageFromGallery());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Galeriden görsel seçilemedi.');
    }
  };

  const handleCaptureCamera = async () => {
    tap();
    setError('');
    try {
      applyPicked(await captureImageWithCamera());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kamera çekimi başlatılamadı.');
    }
  };

  const handleWebFileChange = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    applyPicked({
      uri: url,
      fileName: file.name,
      mimeType: file.type || 'application/pdf',
      sizeBytes: file.size,
      webFile: file,
    });
  };

  const handleCancelUpload = () => {
    abortRef.current?.abort();
    setUploading(false);
    setProgress(0);
    setError('Yükleme iptal edildi.');
  };

  const handleSave = async () => {
    if (!picked) {
      setError('Lütfen bir PDF veya görsel seç.');
      return;
    }
    const check = validateDocumentFile({
      fileName: picked.fileName,
      mimeType: picked.mimeType,
      sizeBytes: picked.sizeBytes,
    });
    if (!check.valid) {
      setError(check.error ?? 'Geçersiz dosya.');
      return;
    }
    if (hasDuplicateDocument(documents, picked.fileName, picked.sizeBytes, transactionId)) {
      setError('Aynı dosya bu işlemde zaten kayıtlı.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    const docId = uid('doc');
    const finalTitle = title.trim() || picked.fileName;
    setUploading(true);
    setProgress(0.2);
    setError('');

    try {
      const localUri = await saveBinaryToLocalVault({
        docId,
        sourceUri: picked.uri,
        fileName: picked.fileName,
        mimeType: picked.mimeType,
        webFile: picked.webFile,
      });
      if (controller.signal.aborted) return;
      setProgress(0.5);

      let storagePath: string | undefined;
      let syncStatus: 'local' | 'synced' | 'error' = 'local';
      let uploadError: string | undefined;

      if (user && isSupabaseConfigured()) {
        try {
          storagePath = await uploadPrivateDocument({
            userId: user.id,
            docId,
            fileName: picked.fileName,
            mimeType: picked.mimeType,
            sizeBytes: picked.sizeBytes,
            localUri,
            signal: controller.signal,
            onProgress: (p) => setProgress(0.5 + p * 0.45),
          });
          syncStatus = 'synced';
        } catch (err) {
          if (controller.signal.aborted) return;
          syncStatus = 'error';
          uploadError = err instanceof Error ? err.message : 'Bulut yüklemesi başarısız; cihazda saklandı.';
        }
      }

      if (controller.signal.aborted) return;
      setProgress(1);
      aurumStore.getState().addDocument({
        id: docId,
        title: finalTitle,
        fileName: picked.fileName,
        mimeType: picked.mimeType,
        sizeBytes: picked.sizeBytes,
        category,
        transactionId,
        localUri,
        storagePath,
        syncStatus,
        uploadError,
      });

      success();
      setUploading(false);
      close();
    } catch (err) {
      setUploading(false);
      setProgress(0);
      setError(err instanceof Error ? err.message : 'Belge kaydedilemedi. Tekrar dene.');
    }
  };

  return (
    <Sheet visible={visible} title="Belge Ekle" onClose={close}>
      {/* Kaynak Seçimi */}
      <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
        <Pressable
          onPress={handlePickPdf}
          style={({ pressed }) => ({
            flex: 1,
            alignItems: 'center',
            gap: 6,
            paddingVertical: 14,
            borderRadius: RADIUS.md,
            backgroundColor: c.surface2,
            borderWidth: 1,
            borderColor: c.border,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <FileText size={18} color={c.gold} />
          <AText weight="semibold" style={{ fontSize: 12 }}>
            PDF / Dosya
          </AText>
        </Pressable>

        <Pressable
          onPress={handlePickGallery}
          style={({ pressed }) => ({
            flex: 1,
            alignItems: 'center',
            gap: 6,
            paddingVertical: 14,
            borderRadius: RADIUS.md,
            backgroundColor: c.surface2,
            borderWidth: 1,
            borderColor: c.border,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <ImageIcon size={18} color={c.pos} />
          <AText weight="semibold" style={{ fontSize: 12 }}>
            Galeri
          </AText>
        </Pressable>

        <Pressable
          onPress={handleCaptureCamera}
          style={({ pressed }) => ({
            flex: 1,
            alignItems: 'center',
            gap: 6,
            paddingVertical: 14,
            borderRadius: RADIUS.md,
            backgroundColor: c.surface2,
            borderWidth: 1,
            borderColor: c.border,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Camera size={18} color={c.text} />
          <AText weight="semibold" style={{ fontSize: 12 }}>
            Kamera
          </AText>
        </Pressable>
      </View>

      {Platform.OS === 'web' ? (
        <View
          style={{
            padding: 10,
            borderRadius: RADIUS.md,
            backgroundColor: c.surface2,
            borderWidth: 1,
            borderColor: c.border,
            gap: 6,
          }}
        >
          <AText weight="medium" muted style={{ fontSize: 11.5 }}>
            Tarayıcıdan dosya seç (PDF, PNG, JPG · maks 20 MB):
          </AText>
          {React.createElement('input', {
            type: 'file',
            accept: 'application/pdf,image/*',
            'aria-label': 'Dosya yükle',
            onChange: handleWebFileChange,
            style: { color: c.text, fontSize: 12 },
          })}
        </View>
      ) : null}

      {picked ? (
        <Panel elevated gap={4}>
          <AText weight="semibold" style={{ fontSize: 13.5 }} numberOfLines={1}>
            {picked.fileName}
          </AText>
          <AText weight="medium" muted style={{ fontSize: 12 }}>
            {picked.mimeType} · {formatFileSize(picked.sizeBytes)}
          </AText>
        </Panel>
      ) : null}

      <Field label="Belge başlığı" value={title} onChangeText={setTitle} placeholder="ör. Aralık 2026 Maaş Bordrosu" />

      <View style={{ gap: SPACING.sm }}>
        <FieldLabel>Kategori</FieldLabel>
        <ChipRow scroll>
          {DOCUMENT_CATEGORIES.map((cat) => (
            <Chip
              key={cat.key}
              label={cat.short}
              active={category === cat.key}
              onPress={() => {
                tap();
                setCategory(cat.key);
              }}
            />
          ))}
        </ChipRow>
      </View>

      {transactions.length > 0 ? (
        <View style={{ gap: SPACING.sm }}>
          <FieldLabel>İlişkili işlem (opsiyonel)</FieldLabel>
          <ChipRow scroll>
            <Chip label="Bağlama" active={!transactionId} onPress={() => setTransactionId(undefined)} />
            {transactions.slice(0, 8).map((tx) => (
              <Chip
                key={tx.id}
                label={tx.note || tx.occurredOn}
                active={transactionId === tx.id}
                onPress={() => {
                  tap();
                  setTransactionId(tx.id);
                }}
              />
            ))}
          </ChipRow>
        </View>
      ) : null}

      {uploading ? (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <AText weight="medium" muted style={{ fontSize: 12 }}>
              Belge kaydediliyor… %{Math.round(progress * 100)}
            </AText>
            <Pressable onPress={handleCancelUpload}>
              <AText weight="semibold" style={{ fontSize: 12, color: c.neg }}>
                İptal et
              </AText>
            </Pressable>
          </View>
          <ProgressBar value={progress} height={6} />
        </View>
      ) : null}

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          padding: 10,
          borderRadius: RADIUS.sm,
          backgroundColor: c.surface2,
        }}
      >
        <ShieldCheck size={15} color={c.gold} />
        <AText weight="medium" muted style={{ fontSize: 11.5, flex: 1 }}>
          Belgeler yalnızca senin özel kasanda saklanır; açık onayın olmadan dış AI servislerine gönderilmez.
        </AText>
      </View>

      {error ? (
        <View style={{ gap: 6 }}>
          <AText weight="semibold" style={{ fontSize: 12.5, color: c.neg }}>
            {error}
          </AText>
          {picked && !uploading ? (
            <SecondaryButton label="Tekrar dene" small onPress={handleSave} />
          ) : null}
        </View>
      ) : null}

      <GoldButton
        label={uploading ? 'Kaydediliyor…' : 'Kasaya Kaydet'}
        loading={uploading}
        icon={<Upload size={16} color={c.onGold} />}
        onPress={handleSave}
      />
    </Sheet>
  );
}
