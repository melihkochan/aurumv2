import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

export interface OtaCheckResult {
  status: 'updated' | 'up-to-date' | 'unavailable' | 'error';
  message: string;
}

export async function checkAndApplyOtaUpdate(): Promise<OtaCheckResult> {
  if (Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) {
    return {
      status: 'unavailable',
      message: 'OTA güncellemeleri yalnızca kurulu üretim/preview derlemelerinde aktiftir.',
    };
  }

  try {
    const check = await Updates.checkForUpdateAsync();
    if (!check.isAvailable) {
      return { status: 'up-to-date', message: 'Uygulaman zaten en güncel sürümde.' };
    }
    await Updates.fetchUpdateAsync();
    await Updates.reloadAsync();
    return { status: 'updated', message: 'Yeni güncelleme indirildi ve uygulandı.' };
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Güncelleme kontrol edilemedi.',
    };
  }
}
