import { AlertTriangle, CheckCircle2, Info } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';
import { AText } from './AText';

export function ToastBanner() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const toast = useUi((s) => s.toast);

  if (!toast) return null;

  const isErr = toast.tone === 'error';
  const isInfo = toast.tone === 'info';
  const accent = isErr ? c.neg : isInfo ? c.gold : c.pos;

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: insets.top + 10,
        left: SPACING.lg,
        right: SPACING.lg,
        alignItems: 'center',
        zIndex: 999,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderRadius: RADIUS.pill,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: accent + '55',
          shadowColor: '#000',
          shadowOpacity: c.dark ? 0.4 : 0.12,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
          elevation: 6,
        }}
      >
        {isErr ? (
          <AlertTriangle size={15} color={accent} />
        ) : isInfo ? (
          <Info size={15} color={accent} />
        ) : (
          <CheckCircle2 size={15} color={accent} />
        )}
        <AText weight="semibold" style={{ fontSize: 13 }}>
          {toast.message}
        </AText>
      </View>
    </View>
  );
}
