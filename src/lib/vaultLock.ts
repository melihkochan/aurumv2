import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export { sha256Hex } from '@/domain/sha256';

const VAULT_PIN_KEY = 'aurum_vault_pin_hash_v1';

export async function getLocalVaultPinHash(): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(VAULT_PIN_KEY) : null;
    } catch {
      return null;
    }
  }
  try {
    return await SecureStore.getItemAsync(VAULT_PIN_KEY);
  } catch {
    return null;
  }
}

export async function saveLocalVaultPinHash(hash: string | null): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      if (typeof localStorage !== 'undefined') {
        if (hash) localStorage.setItem(VAULT_PIN_KEY, hash);
        else localStorage.removeItem(VAULT_PIN_KEY);
      }
    } catch {
      // yoksay
    }
    return;
  }
  try {
    if (hash) await SecureStore.setItemAsync(VAULT_PIN_KEY, hash);
    else await SecureStore.deleteItemAsync(VAULT_PIN_KEY);
  } catch {
    // yoksay
  }
}

export async function canUseBiometrics(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    return hasHardware && enrolled;
  } catch {
    return false;
  }
}

export async function authenticateBiometrics(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const res = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Belge Kasasının Kilidini Aç',
      fallbackLabel: 'PIN ile Aç',
      cancelLabel: 'İptal',
    });
    return res.success;
  } catch {
    return false;
  }
}
