import React from 'react';
import { View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Panel } from '@/components/ui/Panel';
import { SPACING } from '@/theme/spacing';

interface ChartContainerProps {
  title: string;
  icon?: React.ReactNode;
  right?: React.ReactNode;
  subtitle?: string;
  children: React.ReactNode;
}

export function ChartContainer({ title, icon, right, subtitle, children }: ChartContainerProps) {
  return (
    <Panel gap={SPACING.md}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
          {icon}
          <View style={{ gap: 1 }}>
            <AText weight="bold" style={{ fontSize: 15 }}>
              {title}
            </AText>
            {subtitle ? (
              <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                {subtitle}
              </AText>
            ) : null}
          </View>
        </View>
        {right}
      </View>
      {children}
    </Panel>
  );
}
