import React from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/theme/colors';
import { SPACING } from '@/theme/spacing';
import { AText } from './AText';

interface ScreenProps {
  title?: string;
  subtitle?: string;
  right?: React.ReactNode;
  header?: React.ReactNode;
  children: React.ReactNode;
  /** Alt sekme çubuğu için boşluk bırak */
  tabs?: boolean;
}

export function ScreenHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.md }}>
      <View style={{ flex: 1, gap: 2 }}>
        <AText weight="bold" variant="h2">
          {title}
        </AText>
        {subtitle ? (
          <AText weight="medium" variant="secondary" muted>
            {subtitle}
          </AText>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function Screen({ title, subtitle, right, header, children, tabs = true }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const c = useColors();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + SPACING.md,
          paddingHorizontal: SPACING.lg,
          paddingBottom: tabs ? insets.bottom + 104 : insets.bottom + SPACING.xxl,
          gap: SPACING.lg,
          alignSelf: 'center',
          width: '100%',
          maxWidth: 600,
        }}
      >
        {header}
        {!header && title ? <ScreenHeader title={title} subtitle={subtitle} right={right} /> : null}
        {children}
      </ScrollView>
    </View>
  );
}

export const ScreenContainer = Screen;

export function SectionTitle({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 22 }}>
      <AText weight="semibold" style={{ fontSize: 13.5, letterSpacing: -0.1 }} muted>
        {title}
      </AText>
      {right}
    </View>
  );
}

export const SectionHeader = SectionTitle;
