import type { Session, User } from '@supabase/supabase-js';
import { create } from 'zustand';
import { aurumStore } from './useAurum';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { migrateLocalDataToCloud, type MigrationResult } from '@/lib/supabase/migration';

export type SyncStatus = 'local-only' | 'ready' | 'syncing' | 'synced' | 'error';

interface AuthState {
  initialized: boolean;
  configured: boolean;
  loading: boolean;
  user: User | null;
  session: Session | null;
  syncStatus: SyncStatus;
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
  migrateLocalToCloud: () => Promise<MigrationResult | null>;
  clearMessages: () => void;
}

let unsubAuth: (() => void) | null = null;

export const useAuth = create<AuthState>((set, get) => ({
  initialized: false,
  configured: isSupabaseConfigured(),
  loading: false,
  user: null,
  session: null,
  syncStatus: isSupabaseConfigured() ? 'ready' : 'local-only',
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
        set({ initialized: true, configured: true, error: error.message });
      } else {
        set({
          initialized: true,
          configured: true,
          session: data.session,
          user: data.session?.user ?? null,
          syncStatus: data.session ? 'ready' : 'local-only',
        });
      }

      if (!unsubAuth) {
        const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
          set({
            session,
            user: session?.user ?? null,
            syncStatus: session ? get().syncStatus : 'local-only',
          });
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
      set({ loading: false, error: error.message });
      return false;
    }
    set({
      loading: false,
      session: data.session,
      user: data.user,
      syncStatus: 'ready',
      info: 'Giriş başarılı.',
    });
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
      set({ loading: false, error: error.message });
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
        syncStatus: 'ready',
        info: 'Hesabın oluşturuldu ve giriş yapıldı.',
      });
    }
    return true;
  },

  signOut: async () => {
    const supabase = getSupabaseClient();
    set({ loading: true, error: null, info: null });
    if (supabase) {
      await supabase.auth.signOut();
    }
    set({
      loading: false,
      session: null,
      user: null,
      syncStatus: 'local-only',
      info: 'Çıkış yapıldı. Yerel verilerin cihazında güvende.',
    });
  },

  resendVerification: async (email) => {
    const supabase = getSupabaseClient();
    if (!supabase) return false;
    set({ loading: true, error: null, info: null });
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
    if (error) {
      set({ loading: false, error: error.message });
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
      set({ loading: false, error: error.message });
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
      set({ loading: false, error: error.message });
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
    await supabase.auth.signOut();
    set({
      loading: false,
      user: null,
      session: null,
      syncStatus: 'local-only',
      info: 'Bulut hesabın kalıcı olarak silindi.',
    });
    return true;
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
}));
