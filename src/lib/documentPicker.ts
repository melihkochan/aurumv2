import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { MAX_DOCUMENT_BYTES } from '@/domain/documents';

export interface PickedDocumentAsset {
  uri: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  webFile?: Blob;
}

export async function pickDocumentFromDevice(): Promise<PickedDocumentAsset | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (res.canceled || !res.assets?.[0]) return null;
  const asset = res.assets[0];
  const size = asset.size ?? (asset.file ? asset.file.size : 0);
  if (size > MAX_DOCUMENT_BYTES) {
    throw new Error('Dosya boyutu 20 MB sınırını aşıyor.');
  }

  return {
    uri: asset.uri,
    fileName: asset.name || `belge_${Date.now()}.pdf`,
    mimeType: asset.mimeType || 'application/pdf',
    sizeBytes: size,
    webFile: asset.file ?? undefined,
  };
}

export async function pickImageFromGallery(): Promise<PickedDocumentAsset | null> {
  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      throw new Error('Galeri erişimi için izin gerekiyor.');
    }
  }

  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 0.9,
  });

  if (res.canceled || !res.assets?.[0]) return null;
  const asset = res.assets[0];
  const size = asset.fileSize ?? (asset.file ? asset.file.size : 0);
  if (size > MAX_DOCUMENT_BYTES) {
    throw new Error('Görsel boyutu 20 MB sınırını aşıyor.');
  }

  return {
    uri: asset.uri,
    fileName: asset.fileName || `gorsel_${Date.now()}.jpg`,
    mimeType: asset.mimeType || 'image/jpeg',
    sizeBytes: size,
    webFile: asset.file ?? undefined,
  };
}

export async function captureImageWithCamera(): Promise<PickedDocumentAsset | null> {
  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      throw new Error('Kamera çekimi için izin gerekiyor.');
    }
  }

  const res = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 0.9,
  });

  if (res.canceled || !res.assets?.[0]) return null;
  const asset = res.assets[0];
  const size = asset.fileSize ?? (asset.file ? asset.file.size : 0);
  if (size > MAX_DOCUMENT_BYTES) {
    throw new Error('Görsel boyutu 20 MB sınırını aşıyor.');
  }

  return {
    uri: asset.uri,
    fileName: asset.fileName || `kamera_${Date.now()}.jpg`,
    mimeType: asset.mimeType || 'image/jpeg',
    sizeBytes: size,
    webFile: asset.file ?? undefined,
  };
}

export async function shareOrDownloadFile(uri: string, fileName: string, mimeType: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined') {
      const a = document.createElement('a');
      a.href = uri;
      a.download = fileName;
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
    return;
  }

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('Bu cihazda paylaşım desteklenmiyor.');
  }
  await Sharing.shareAsync(uri, { mimeType, dialogTitle: fileName });
}
