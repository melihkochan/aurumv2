import type { Session, User } from '@supabase/supabase-js';
import { create } from 'zustand';
import { aurumStore } from './useAurum';
import {
  bootstrapCloudForUser,
  resetAutoSyncSession,
  setSyncStateHandler,
  syncNow as runSyncNow,
  wipeAllDataEverywhere,
  type AutoSyncStatus,
} from '@/lib/supabase/autoSync';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { revokeCurrentMobileDevice, rotateMobileDeviceKey } from '@/lib/supabase/devicesAndRooms';
import { migrateLocalDataToCloud, type MigrationResult } from '@/lib/supabase/migration';

export type SyncStatus = AutoSyncStatus;

function localizeAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) {
    return 'E-posta veya şifre hatalı.';
  }
  if (m.includes('email not confirmed')) {
    return 'E-posta adresin henüz doğrulanmamış. Gelen kutunu kontrol et veya doğrulamayı tekrar gönder.';
  }
  if (m.includes('user already registered')) {
    return 'Bu e-posta adresiyle zaten bir hesap var. Giriş yapmayı dene.';
  }
  if (m.includes('rate limit') || m.includes('security purposes')) {
    return 'Çok fazla deneme yapıldı. Lütfen kısa bir süre sonra tekrar dene.';
  }
  if (m.includes('password should be at least')) {
    return 'Şifre en az 6 karakter olmalı.';
  }
  if (m.includes('unable to validate email')) {
    return 'Geçerli bir e-posta adresi gir.';
  }
  return message;
}

interface AuthState {
  initialized: boolean;
  configured: boolean;
  loading: boolean;
  user: User | null;
  session: Session | null;
  syncStatus: SyncStatus;
  pendingChanges: boolean;
  lastSyncedAt: string | null;
  error: string | null;
  info: string | null;

  init: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<boolean>;
  signUp: (email: string, password: string, fullName?: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  resendVerification: (email: string) => Promise<boolean>;
  requestPasswordReset: (email: string) => Promise<boolean>;
  updatePassword: (newPassword: string) => Promise<boolean>;
  deleteAccount: () => Promise<boolean>;
  wipeAllData: () => Promise<boolean>;
  syncNow: () => Promise<boolean>;
  migrateLocalToCloud: () => Promise<MigrationResult | null>;
  clearMessages: () => void;
}

let unsubAuth: (() => void) | null = null;

export const useAuth = create<AuthState>((set, get) => {
  setSyncStateHandler((patch) => set(patch));

  return {
    initialized: false,
    configured: isSupabaseConfigured(),
    loading: false,
    user: null,
    session: null,
    syncStatus: isSupabaseConfigured() ? 'ready' : 'local-only',
    pendingChanges: false,
    lastSyncedAt: null,
    error: null,
    info: null,

    clearMessages: () => set({ error: null, info: null }),

    init: async () => {
      const configured = isSupabaseConfigured();
      const supabase = getSupabaseClient();
      if (!configured || !supabase) {
        set({ initialized: true, configured: false, syncStatus: 'local-only' });
        return;
      }

      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) {
          set({ initialized: true, configured: true, error: localizeAuthError(error.message) });
        } else {
          set({
            initialized: true,
            configured: true,
            session: data.session,
            user: data.session?.user ?? null,
            syncStatus: data.session ? 'ready' : 'local-only',
          });
          if (data.session?.user) {
            void bootstrapCloudForUser(data.session.user.id);
          }
        }

        if (!unsubAuth) {
          const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
            set({
              session,
              user: session?.user ?? null,
              syncStatus: session ? get().syncStatus : 'local-only',
            });
            if (event === 'SIGNED_IN' && session?.user) {
              void bootstrapCloudForUser(session.user.id);
            } else if (event === 'SIGNED_OUT') {
              resetAutoSyncSession();
            }
          });
          unsubAuth = () => sub.subscription.unsubscribe();
        }
      } catch (err) {
        set({
          initialized: true,
          configured,
          error: err instanceof Error ? err.message : 'Oturum başlatılamadı.',
        });
      }
    },

    signIn: async (email, password) => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        set({ error: 'Bulut bağlantısı yapılandırılmadı (.env ayarlayın).' });
        return false;
      }
      set({ loading: true, error: null, info: null });
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) {
        set({ loading: false, error: localizeAuthError(error.message) });
        return false;
      }
      set({
        loading: false,
        session: data.session,
        user: data.user,
        syncStatus: 'syncing',
        info: 'Giriş başarılı. Veriler bulutla eşitleniyor...',
      });
      if (data.user) {
        await rotateMobileDeviceKey();
        void bootstrapCloudForUser(data.user.id);
      }
      return true;
    },

    signUp: async (email, password, fullName) => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        set({ error: 'Bulut bağlantısı yapılandırılmadı (.env ayarlayın).' });
        return false;
      }
      set({ loading: true, error: null, info: null });
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: fullName?.trim() ? { display_name: fullName.trim() } : undefined,
        },
      });
      if (error) {
        set({ loading: false, error: localizeAuthError(error.message) });
        return false;
      }
      if (!data.session) {
        set({
          loading: false,
          info: 'Hesap oluşturuldu. E-postana gelen doğrulama bağlantısına tıkla.',
        });
      } else {
        set({
          loading: false,
          session: data.session,
          user: data.user,
          syncStatus: 'syncing',
          info: 'Hesabın oluşturuldu; verilerin buluta aktarılıyor...',
        });
        if (data.user) {
          await rotateMobileDeviceKey();
          void bootstrapCloudForUser(data.user.id);
        }
      }
      return true;
    },

    signOut: async () => {
      const supabase = getSupabaseClient();
      const currentUserId = get().user?.id;
      set({ loading: true, error: null, info: null });
      if (currentUserId) {
        await revokeCurrentMobileDevice(currentUserId).catch(() => {});
      }
      await rotateMobileDeviceKey();
      resetAutoSyncSession();
      if (supabase) {
        await supabase.auth.signOut({ scope: 'local' });
      }
      set({
        loading: false,
        session: null,
        user: null,
        syncStatus: 'local-only',
        pendingChanges: false,
        lastSyncedAt: null,
        info: 'Çıkış yapıldı. Yerel verilerin cihazında güvende.',
      });
    },

    resendVerification: async (email) => {
      const supabase = getSupabaseClient();
      if (!supabase) return false;
      set({ loading: true, error: null, info: null });
      const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
      if (error) {
        set({ loading: false, error: localizeAuthError(error.message) });
        return false;
      }
      set({ loading: false, info: 'Doğrulama e-postası yeniden gönderildi.' });
      return true;
    },

    requestPasswordReset: async (email) => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        set({ error: 'Bulut bağlantısı yapılandırılmadı (.env ayarlayın).' });
        return false;
      }
      set({ loading: true, error: null, info: null });
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
      if (error) {
        set({ loading: false, error: localizeAuthError(error.message) });
        return false;
      }
      set({ loading: false, info: 'Şifre sıfırlama bağlantısı e-postana gönderildi.' });
      return true;
    },

    updatePassword: async (newPassword) => {
      const supabase = getSupabaseClient();
      if (!supabase) return false;
      set({ loading: true, error: null, info: null });
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        set({ loading: false, error: localizeAuthError(error.message) });
        return false;
      }
      set({ loading: false, info: 'Şifren güncellendi.' });
      return true;
    },

    deleteAccount: async () => {
      const supabase = getSupabaseClient();
      const user = get().user;
      if (!supabase || !user) return false;
      set({ loading: true, error: null, info: null });
      const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
      if (error) {
        set({ loading: false, error: `Hesap silinemedi: ${error.message}` });
        return false;
      }
      await rotateMobileDeviceKey();
      resetAutoSyncSession();
      await supabase.auth.signOut({ scope: 'local' });
      set({
        loading: false,
        user: null,
        session: null,
        syncStatus: 'local-only',
        pendingChanges: false,
        lastSyncedAt: null,
        info: 'Bulut hesabın kalıcı olarak silindi.',
      });
      return true;
    },

    wipeAllData: async () => {
      set({ loading: true, error: null, info: null });
      const ok = await wipeAllDataEverywhere();
      if (ok) {
        set({ loading: false, info: 'Cihaz ve buluttaki tüm veriler sıfırlandı.' });
      } else {
        set({ loading: false });
      }
      return ok;
    },

    syncNow: async () => {
      const user = get().user;
      if (!user) {
        set({ error: 'Eşitleme için önce bulut hesabına giriş yapmalısın.' });
        return false;
      }
      set({ error: null, info: null });
      const ok = await runSyncNow();
      if (ok) {
        set({ info: 'Verilerin bulutla başarıyla eşitlendi.' });
      }
      return ok;
    },

    migrateLocalToCloud: async () => {
      const supabase = getSupabaseClient();
      const user = get().user;
      if (!supabase || !user) {
        set({ error: 'Aktarım için önce bulut hesabına giriş yapmalısın.' });
        return null;
      }
      set({ syncStatus: 'syncing', loading: true, error: null, info: null });
      try {
        const storeState = aurumStore.getState();
        const result = await migrateLocalDataToCloud(storeState, user.id, supabase);
        set({
          syncStatus: 'synced',
          loading: false,
          pendingChanges: false,
          lastSyncedAt: new Date().toISOString(),
          info: `${result.uploadedRecords} kayıt ve ${result.uploadedFiles} belge güvenle buluta aktarıldı.`,
        });
        return result;
      } catch (err) {
        set({
          syncStatus: 'error',
          loading: false,
          error: err instanceof Error ? err.message : 'Aktarım başarısız; yerel verilerin korundu.',
        });
        return null;
      }
    },
  };
});
