import AsyncStorage from '@react-native-async-storage/async-storage';
import { useStore } from 'zustand';
import { createAurumStore, type AurumState } from './createAurumStore';

export const aurumStore = createAurumStore(AsyncStorage);

export function useAurum<T>(selector: (s: AurumState) => T): T {
  return useStore(aurumStore, selector);
}
