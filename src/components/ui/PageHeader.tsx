import { useRouter } from 'expo-router';
import { ArrowLeft, Plus } from 'lucide-react-native';
import React from 'react';
import { Pressable, View } from 'react-native';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';
import { AText } from './AText';
import { IconButton } from './Parts';

interface HeaderActionPillProps {
  label: string;
  onPress: () => void;
  icon?: React.ReactNode;
  tone?: 'gold' | 'neutral';
  accessibilityLabel?: string;
}

export function HeaderActionPill({
  label,
  onPress,
  icon,
  tone = 'gold',
  accessibilityLabel,
}: HeaderActionPillProps) {
  const c = useColors();
  const isGold = tone === 'gold';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => ({
        height: 36,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 13,
        borderRadius: RADIUS.pill,
        backgroundColor: isGold ? c.goldSoft : c.surface2,
        borderWidth: 1,
        borderColor: isGold ? c.goldBorder : c.border,
        opacity: pressed ? 0.76 : 1,
      })}
    >
      {icon}
      <AText weight="semibold" style={{ fontSize: 12.5, color: isGold ? c.gold : c.text }}>
        {label}
      </AText>
    </Pressable>
  );
}

interface DashboardHeaderProps {
  title: string;
  subtitle: string;
  right?: React.ReactNode;
}

export function DashboardHeader({ title, subtitle, right }: DashboardHeaderProps) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.md, flex: 1 }}>
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: RADIUS.sm,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.goldBorder,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AText weight="bold" style={{ fontSize: 15, color: c.gold }}>
            A
          </AText>
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <AText weight="semibold" style={{ fontSize: 15 }} numberOfLines={1}>
            {title}
          </AText>
          <AText weight="medium" muted style={{ fontSize: 12 }} numberOfLines={1}>
            {subtitle}
          </AText>
        </View>
      </View>
      {right}
    </View>
  );
}

interface MainSectionHeaderProps {
  title: string;
  subtitle?: string;
  badge?: string;
  right?: React.ReactNode;
}

export function MainSectionHeader({ title, subtitle, badge, right }: MainSectionHeaderProps) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.md }}>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <AText weight="bold" style={{ fontSize: 26, lineHeight: 32, letterSpacing: -0.5 }}>
            {title}
          </AText>
          {badge ? (
            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: RADIUS.pill,
                backgroundColor: c.goldSoft,
                borderWidth: 1,
                borderColor: c.goldBorder,
              }}
            >
              <AText weight="semibold" tabular style={{ fontSize: 11, color: c.gold }}>
                {badge}
              </AText>
            </View>
          ) : null}
        </View>
        {subtitle ? (
          <AText weight="medium" muted style={{ fontSize: 13 }} numberOfLines={1}>
            {subtitle}
          </AText>
        ) : null}
      </View>
      {right ? <View style={{ flexShrink: 0 }}>{right}</View> : null}
    </View>
  );
}

interface DetailPageHeaderProps {
  title: string;
  subtitle?: string;
  statusBadge?: string;
  onBack?: () => void;
  right?: React.ReactNode;
}

export function DetailPageHeader({ title, subtitle, statusBadge, onBack, right }: DetailPageHeaderProps) {
  const c = useColors();
  const router = useRouter();
  const handleBack = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')));

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.md, flex: 1 }}>
        <IconButton accessibilityLabel="Geri" onPress={handleBack}>
          <ArrowLeft size={17} color={c.text} strokeWidth={1.9} />
        </IconButton>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <AText weight="bold" style={{ fontSize: 22, lineHeight: 27, letterSpacing: -0.4 }} numberOfLines={1}>
              {title}
            </AText>
            {statusBadge ? (
              <View
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 2,
                  borderRadius: RADIUS.pill,
                  backgroundColor: c.surface2,
                  borderWidth: 1,
                  borderColor: c.border,
                }}
              >
                <AText weight="semibold" style={{ fontSize: 10.5, color: c.muted }}>
                  {statusBadge}
                </AText>
              </View>
            ) : null}
          </View>
          {subtitle ? (
            <AText weight="medium" muted style={{ fontSize: 12.5 }} numberOfLines={1}>
              {subtitle}
            </AText>
          ) : null}
        </View>
      </View>
      {right ? <View style={{ flexShrink: 0 }}>{right}</View> : null}
    </View>
  );
}

interface DocumentHeaderProps {
  title: string;
  countLabel: string;
  onUpload: () => void;
  onBack?: () => void;
}

export function DocumentHeader({ title, countLabel, onUpload, onBack }: DocumentHeaderProps) {
  const c = useColors();
  const router = useRouter();
  const handleBack = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')));

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.md, flex: 1 }}>
        <IconButton accessibilityLabel="Geri" onPress={handleBack}>
          <ArrowLeft size={17} color={c.text} strokeWidth={1.9} />
        </IconButton>
        <View style={{ flex: 1, gap: 2 }}>
          <AText weight="bold" style={{ fontSize: 22, lineHeight: 27, letterSpacing: -0.4 }} numberOfLines={1}>
            {title}
          </AText>
          <AText weight="medium" muted tabular style={{ fontSize: 12.5 }} numberOfLines={1}>
            {countLabel}
          </AText>
        </View>
      </View>
      <HeaderActionPill
        label="Yükle"
        icon={<Plus size={15} color={c.gold} strokeWidth={2.2} />}
        onPress={onUpload}
        accessibilityLabel="Yeni belge yükle"
      />
    </View>
  );
}
