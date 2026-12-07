import type { Tabs } from 'expo-router';
import { ArrowLeftRight, LayoutDashboard, Plus, Target, Wallet } from 'lucide-react-native';
import React from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AText } from '@/components/ui/AText';
import { tap } from '@/lib/haptics';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { barShadow } from '@/theme/shadows';

type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

const META: Record<string, { label: string; Icon: typeof Wallet }> = {
  index: { label: 'Özet', Icon: LayoutDashboard },
  islemler: { label: 'İşlemler', Icon: ArrowLeftRight },
  kasa: { label: 'Kasa', Icon: Wallet },
  hedefler: { label: 'Hedefler', Icon: Target },
};

export function TabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const openAdd = useUi((s) => s.openAdd);

  const items = state.routes.map((route, index) => ({ route, index }));
  const left = items.slice(0, 2);
  const right = items.slice(2);

  const renderItem = ({ route, index }: { route: (typeof items)[number]['route']; index: number }) => {
    const meta = META[route.name];
    if (!meta) return null;
    const focused = state.index === index;
    const color = focused ? c.gold : c.muted;

    return (
      <Pressable
        key={route.key}
        accessibilityRole="button"
        accessibilityLabel={meta.label}
        onPress={() => {
          tap();
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        }}
        style={({ pressed }) => ({
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 3,
          paddingVertical: 5,
          opacity: pressed ? 0.72 : 1,
        })}
      >
        <View
          style={{
            width: 18,
            height: 2.5,
            borderRadius: 2,
            marginBottom: 1,
            backgroundColor: focused ? c.gold : 'transparent',
          }}
        />
        <meta.Icon size={20} color={color} strokeWidth={focused ? 2.1 : 1.7} />
        <AText weight={focused ? 'semibold' : 'medium'} style={{ fontSize: 10.5, color }}>
          {meta.label}
        </AText>
      </Pressable>
    );
  };

  return (
    <View
      style={[
        {
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: c.surface,
          borderTopWidth: 1,
          borderTopColor: c.border,
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 10),
          alignItems: 'center',
        },
        barShadow(c.dark),
      ]}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          width: '100%',
          maxWidth: 520,
          paddingHorizontal: 10,
        }}
      >
        {left.map(renderItem)}

        <View style={{ width: 68, alignItems: 'center', justifyContent: 'center' }}>
          <Pressable
            accessibilityLabel="Ekle"
            onPress={() => openAdd('expense')}
            style={({ pressed }) => ({
              width: 46,
              height: 46,
              borderRadius: RADIUS.md + 1,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: c.gold,
              opacity: pressed ? 0.88 : 1,
              transform: [{ scale: pressed ? 0.94 : 1 }],
            })}
          >
            <Plus size={22} color={c.onGold} strokeWidth={2.4} />
          </Pressable>
        </View>

        {right.map(renderItem)}
      </View>
    </View>
  );
}
