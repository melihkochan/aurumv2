import '../src/lib/web-polyfills';
import '../src/global.css';
import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/manrope';
import * as Notifications from 'expo-notifications';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { HeroUINativeProviderRaw as HeroUINativeProvider } from 'heroui-native/provider-raw';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Uniwind } from 'uniwind';
import { DocumentPreviewModal } from '@/components/documents/DocumentPreviewModal';
import { AddSheet } from '@/features/add/AddSheet';
import { AccountSheet } from '@/features/add/AccountSheet';
import { GoalSheet } from '@/features/add/GoalSheet';
import { DebtPaymentSheet } from '@/features/debts/DebtPaymentSheet';
import { DebtSheet } from '@/features/debts/DebtSheet';
import { DocumentUploadSheet } from '@/features/documents/DocumentUploadSheet';
import { ToastBanner } from '@/components/ui/ToastBanner';
import { ReportExportSheet } from '@/features/reports/ReportExportSheet';
import { TxDetailSheet } from '@/features/transactions/TxDetailSheet';
import { useMarketSync } from '@/lib/marketClient';
import { configureNotifications, startNotificationAutoSync } from '@/lib/notifications';
import { registerExpoPushToken, startRealtimeNotificationBridge } from '@/lib/pushNotifications';
import { startAutoSyncListeners } from '@/lib/supabase/autoSync';
import { useAuth } from '@/store/useAuth';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useColors } from '@/theme/colors';

function useHydrated() {
  const [hydrated, setHydrated] = useState(aurumStore.persist.hasHydrated());
  useEffect(() => {
    const unsub = aurumStore.persist.onFinishHydration(() => setHydrated(true));
    setHydrated(aurumStore.persist.hasHydrated());
    return unsub;
  }, []);
  return hydrated;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });
  const hydrated = useHydrated();
  const theme = useAurum((s) => s.profile.theme);
  const authUserId = useAuth((s) => s.user?.id);
  const router = useRouter();
  const c = useColors();

  useEffect(() => {
    Uniwind.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (!hydrated) return;
    configureNotifications();
    startNotificationAutoSync();
    aurumStore.getState().processRecurring();
    startAutoSyncListeners();
    void useAuth.getState().init();
    void useMarketSync.getState().refresh(false);
  }, [hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
      const route = (resp.notification.request.content.data as { route?: string } | undefined)?.route;
      if (route && typeof route === 'string') {
        router.push(route as never);
      }
    });
    return () => sub.remove();
  }, [hydrated, router]);

  useEffect(() => {
    if (!hydrated || !authUserId) return;
    void registerExpoPushToken(authUserId);
    const stopBridge = startRealtimeNotificationBridge(authUserId);
    return () => stopBridge();
  }, [hydrated, authUserId]);

  if (!fontsLoaded || !hydrated) {
    return <View className="flex-1 bg-background" />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <HeroUINativeProvider>
          <View className="flex-1 bg-background">
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'fade' }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="hesap/[id]" />
              <Stack.Screen name="varlik/[key]" />
              <Stack.Screen name="takvim" />
              <Stack.Screen name="piyasa" />
              <Stack.Screen name="analiz" />
              <Stack.Screen name="belgeler" />
              <Stack.Screen name="notlar" />
              <Stack.Screen name="bildirimler" />
              <Stack.Screen name="ayarlar" />
              <Stack.Screen name="giris" />
              <Stack.Screen name="qr-giris" />
              <Stack.Screen name="ortak-borclar" />
            </Stack>
            <AddSheet />
            <GoalSheet />
            <AccountSheet />
            <DebtSheet />
            <DebtPaymentSheet />
            <TxDetailSheet />
            <DocumentUploadSheet />
            <DocumentPreviewModal />
            <ReportExportSheet />
            <ToastBanner />
            <StatusBar style={c.dark ? 'light' : 'dark'} />
          </View>
        </HeroUINativeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
