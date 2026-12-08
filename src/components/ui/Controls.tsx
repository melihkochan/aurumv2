import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View, type TextInputProps } from 'react-native';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';
import { FONT_FAMILY } from '@/theme/typography';
import { AText } from './AText';

/* ------------------------------ Chip ------------------------------ */

interface ChipProps {
  label: string;
  active?: boolean;
  onPress?: () => void;
  icon?: React.ReactNode;
}

export function Chip({ label, active = false, onPress, icon }: ChipProps) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 13,
        paddingVertical: 8,
        borderRadius: RADIUS.pill,
        borderWidth: 1,
        backgroundColor: active ? c.goldSoft : c.surface2,
        borderColor: active ? c.goldBorder : c.border,
        opacity: pressed ? 0.82 : 1,
      })}
    >
      {icon}
      <AText weight={active ? 'semibold' : 'medium'} style={{ fontSize: 13, color: active ? c.gold : c.text }}>
        {label}
      </AText>
    </Pressable>
  );
}

export function ChipRow({ children, scroll = false }: { children: React.ReactNode; scroll?: boolean }) {
  if (scroll) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SPACING.sm, paddingRight: SPACING.sm }}>
        {children}
      </ScrollView>
    );
  }
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm }}>{children}</View>;
}

/* --------------------------- Segmented --------------------------- */

interface SegmentedProps<T extends string> {
  options: ReadonlyArray<{ key: T; label: string }>;
  value: T;
  onChange: (key: T) => void;
}

export function Segmented<T extends string>({ options, value, onChange }: SegmentedProps<T>) {
  const c = useColors();
  return (
    <View
      style={{
        flexDirection: 'row',
        padding: 3,
        borderRadius: RADIUS.md,
        backgroundColor: c.surface,
        borderWidth: 1,
        borderColor: c.border,
        gap: 3,
      }}
    >
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            style={({ pressed }) => ({
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              paddingVertical: 8,
              paddingHorizontal: 6,
              borderRadius: RADIUS.sm + 1,
              backgroundColor: active ? (c.dark ? c.surface3 : c.surface2) : 'transparent',
              borderWidth: active ? 1 : 0,
              borderColor: active ? c.borderStrong : 'transparent',
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <AText
              weight={active ? 'semibold' : 'medium'}
              numberOfLines={1}
              style={{ fontSize: 12.5, color: active ? c.text : c.muted }}
            >
              {o.label}
            </AText>
          </Pressable>
        );
      })}
    </View>
  );
}

export const SegmentedTabs = Segmented;

/* ----------------------------- Field ----------------------------- */

interface FieldProps extends TextInputProps {
  label?: string;
  suffix?: string;
  leftIcon?: React.ReactNode;
  error?: string;
}

export function Field({ label, suffix, leftIcon, error, style, onFocus, onBlur, ...rest }: FieldProps) {
  const c = useColors();
  const [focused, setFocused] = useState(false);

  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <AText weight="medium" variant="caption" muted style={{ fontSize: 12 }}>
          {label}
        </AText>
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          borderRadius: RADIUS.md,
          borderWidth: 1,
          borderColor: error ? c.neg : focused ? c.goldBorder : c.border,
          backgroundColor: c.surface2,
          paddingHorizontal: 14,
        }}
      >
        {leftIcon}
        <TextInput
          placeholderTextColor={c.placeholder}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            {
              flex: 1,
              minHeight: 46,
              fontSize: 15,
              color: c.text,
              fontFamily: FONT_FAMILY.medium,
              ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
            } as never,
            style,
          ]}
          {...rest}
        />
        {suffix ? (
          <AText weight="semibold" muted style={{ fontSize: 13 }}>
            {suffix}
          </AText>
        ) : null}
      </View>
      {error ? (
        <AText weight="medium" style={{ fontSize: 12, color: c.neg }}>
          {error}
        </AText>
      ) : null}
    </View>
  );
}

export const FormInput = Field;
export const AurumInput = Field;

export function FieldLabel({ children }: { children: string }) {
  return (
    <AText weight="medium" muted style={{ fontSize: 12 }}>
      {children}
    </AText>
  );
}
