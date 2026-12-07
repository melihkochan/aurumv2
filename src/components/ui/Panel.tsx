import React from 'react';
import { Pressable, View, type ViewProps } from 'react-native';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

interface PanelProps extends ViewProps {
  padding?: number;
  gap?: number;
  elevated?: boolean;
  onPress?: () => void;
  className?: string;
}

/** Standart Aurum kart yüzeyi: ince kenarlıklı, opsiyonel etkileşimli. */
export function Panel({
  padding = SPACING.base,
  gap = 0,
  elevated = false,
  onPress,
  className = '',
  style,
  children,
  ...rest
}: PanelProps) {
  const c = useColors();
  const baseStyle = [
    {
      backgroundColor: elevated ? c.surface2 : c.surface,
      borderColor: c.border,
      borderWidth: 1,
      borderRadius: RADIUS.lg,
      padding,
      gap,
    },
    style,
  ];

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [...baseStyle, { opacity: pressed ? 0.86 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] }]}
        {...(rest as object)}
      >
        {children}
      </Pressable>
    );
  }

  return (
    <View className={className} style={baseStyle} {...rest}>
      {children}
    </View>
  );
}

export const SummaryCard = Panel;
export const AurumCard = Panel;
