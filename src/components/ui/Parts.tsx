import React, { useEffect } from 'react';
import { ActivityIndicator, Pressable, View, type PressableProps } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';
import { AText } from './AText';

const AnimatedView = Animated.createAnimatedComponent(View);

export function ProgressBar({ value, color, height = 5 }: { value: number; color?: string; height?: number }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const pct = Math.max(0, Math.min(1, value));
  const progress = useSharedValue(pct);

  useEffect(() => {
    progress.value = reduced ? pct : withTiming(pct, { duration: 280 });
  }, [pct, reduced, progress]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${progress.value * 100}%`,
  }));

  return (
    <View style={{ height, borderRadius: RADIUS.pill, backgroundColor: c.surface3, overflow: 'hidden' }}>
      <AnimatedView style={[{ height: '100%', borderRadius: RADIUS.pill, backgroundColor: color ?? c.gold }, fillStyle]} />
    </View>
  );
}

export const ProgressIndicator = ProgressBar;

interface GoldButtonProps {
  label: string;
  onPress: () => void;
  icon?: React.ReactNode;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'gold' | 'soft' | 'outline' | 'danger';
  small?: boolean;
}

export function GoldButton({
  label,
  onPress,
  icon,
  disabled = false,
  loading = false,
  variant = 'gold',
  small = false,
}: GoldButtonProps) {
  const c = useColors();
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const isDisabled = disabled || loading;

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const bg =
    variant === 'gold'
      ? c.gold
      : variant === 'soft'
        ? c.goldSoft
        : variant === 'danger'
          ? c.negSoft
          : c.surface;
  const borderColor =
    variant === 'gold'
      ? c.gold
      : variant === 'soft'
        ? c.goldBorder
        : variant === 'danger'
          ? 'transparent'
          : c.borderStrong;
  const fg =
    variant === 'gold'
      ? c.onGold
      : variant === 'soft'
        ? c.gold
        : variant === 'danger'
          ? c.neg
          : c.text;

  return (
    <AnimatedView style={animStyle}>
      <Pressable
        onPress={isDisabled ? undefined : onPress}
        onPressIn={() => {
          if (!isDisabled && !reduced) scale.value = withSpring(0.975, { damping: 18, stiffness: 320 });
        }}
        onPressOut={() => {
          if (!reduced) scale.value = withSpring(1, { damping: 18, stiffness: 320 });
        }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: SPACING.sm,
          minHeight: small ? 38 : 48,
          paddingHorizontal: small ? 14 : 18,
          borderRadius: RADIUS.md,
          backgroundColor: bg,
          borderWidth: 1,
          borderColor,
          opacity: isDisabled ? 0.45 : pressed ? 0.9 : 1,
        })}
      >
        {loading ? <ActivityIndicator size="small" color={fg} /> : icon}
        <AText weight="bold" style={{ fontSize: small ? 13 : 14.5, color: fg }}>
          {label}
        </AText>
      </Pressable>
    </AnimatedView>
  );
}

export const PrimaryButton = GoldButton;
export const AurumButton = GoldButton;

export function SecondaryButton(props: Omit<GoldButtonProps, 'variant'>) {
  return <GoldButton {...props} variant="outline" />;
}

interface IconButtonProps extends Omit<PressableProps, 'style'> {
  children: React.ReactNode;
  size?: number;
  tone?: 'default' | 'gold' | 'danger';
  badgeDot?: boolean;
}

export function IconButton({
  children,
  size = 38,
  tone = 'default',
  badgeDot = false,
  ...rest
}: IconButtonProps) {
  const c = useColors();
  const bg = tone === 'gold' ? c.goldSoft : tone === 'danger' ? c.negSoft : c.surface;
  const borderColor = tone === 'gold' ? c.goldBorder : c.border;

  return (
    <Pressable
      {...rest}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: RADIUS.md,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: bg,
        borderWidth: 1,
        borderColor,
        opacity: pressed ? 0.8 : 1,
        transform: [{ scale: pressed ? 0.96 : 1 }],
        position: 'relative',
      })}
    >
      {children}
      {badgeDot ? (
        <View
          style={{
            position: 'absolute',
            top: 7,
            right: 8,
            width: 7,
            height: 7,
            borderRadius: 4,
            backgroundColor: c.gold,
            borderWidth: 1.5,
            borderColor: bg,
          }}
        />
      ) : null}
    </Pressable>
  );
}

export function EmptyCard({
  title,
  text,
  icon,
  children,
}: {
  title: string;
  text: string;
  icon?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const c = useColors();
  return (
    <View
      style={{
        alignItems: 'center',
        gap: SPACING.sm,
        padding: SPACING.xl,
        borderRadius: RADIUS.lg,
        backgroundColor: c.surface,
        borderWidth: 1,
        borderColor: c.border,
      }}
    >
      {icon ? <View style={{ marginBottom: 4 }}>{icon}</View> : null}
      <AText weight="bold" style={{ fontSize: 15, textAlign: 'center' }}>
        {title}
      </AText>
      <AText weight="medium" variant="secondary" muted style={{ textAlign: 'center', maxWidth: 300 }}>
        {text}
      </AText>
      {children ? <View style={{ marginTop: SPACING.sm, width: '100%' }}>{children}</View> : null}
    </View>
  );
}

export const EmptyState = EmptyCard;

export function LoadingState({ rows = 3 }: { rows?: number }) {
  const c = useColors();
  return (
    <View style={{ gap: SPACING.md }}>
      {Array.from({ length: rows }).map((_, idx) => (
        <View
          key={idx}
          style={{
            height: idx === 0 ? 96 : 64,
            borderRadius: RADIUS.lg,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.border,
            opacity: 0.7 - idx * 0.12,
          }}
        />
      ))}
    </View>
  );
}
