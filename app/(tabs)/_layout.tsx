import { Tabs } from 'expo-router';
import React from 'react';
import { TabBar } from '@/components/navigation/TabBar';

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" options={{ title: 'Özet' }} />
      <Tabs.Screen name="islemler" options={{ title: 'İşlemler' }} />
      <Tabs.Screen name="kasa" options={{ title: 'Kasa' }} />
      <Tabs.Screen name="hedefler" options={{ title: 'Hedefler' }} />
    </Tabs>
  );
}
