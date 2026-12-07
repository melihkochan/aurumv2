import React from 'react';
import { Text, type TextProps } from 'react-native';
import { FONT_FAMILY, TYPE_SCALE, type TypeVariant, type Weight } from '@/theme/typography';
import { useColors } from '@/theme/colors';

export type { Weight, TypeVariant };

export interface ATextProps extends TextProps {
  weight?: Weight;
  variant?: TypeVariant;
  muted?: boolean;
  tabular?: boolean;
  className?: string;
}

export function AText({
  weight = 'regular',
  variant,
  muted = false,
  tabular = false,
  className = '',
  style,
  ...rest
}: ATextProps) {
  const c = useColors();
  const scale = variant ? TYPE_SCALE[variant] : undefined;
  return (
    <Text
      className={className}
      style={[
        {
          color: muted ? c.muted : c.text,
          fontFamily: FONT_FAMILY[weight],
        },
        scale,
        tabular ? { fontVariant: ['tabular-nums'] } : undefined,
        style,
      ]}
      {...rest}
    />
  );
}
