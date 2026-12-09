import React, { useEffect, useRef, useState } from 'react';
import { Animated, type TextStyle } from 'react-native';
import { formatMoney } from '@/domain/money';
import type { Currency } from '@/domain/types';
import { useAurum } from '@/store/useAurum';
import { useColors } from '@/theme/colors';
import { AText, type Weight } from './AText';

export interface MoneyProps {
  minor: number;
  currency?: Currency;
  size?: number;
  weight?: Weight;
  /** Renk: işarete göre otomatik yeşil/kırmızı */
  tone?: 'auto' | 'default' | 'pos' | 'neg' | 'gold' | 'muted';
  signed?: boolean;
  decimals?: boolean;
  animated?: boolean;
  style?: TextStyle;
}

export function Money({
  minor,
  currency = 'TRY',
  size = 15,
  weight = 'bold',
  tone = 'default',
  signed = false,
  decimals = true,
  animated,
  style,
}: MoneyProps) {
  const hidden = useAurum((s) => s.profile.hideBalances);
  const c = useColors();
  const shouldAnimate = animated ?? size >= 24;

  const [displayMinor, setDisplayMinor] = useState(minor);
  const currentRef = useRef(minor);
  const prevHiddenRef = useRef(hidden);

  const opacityAnim = useRef(new Animated.Value(1)).current;
  const translateYAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!shouldAnimate || hidden) {
      currentRef.current = minor;
      setDisplayMinor(minor);
      return;
    }

    const from = currentRef.current;
    const to = minor;
    if (from === to) return;

    const duration = 280;
    const start = Date.now();
    let rafId = 0;

    const step = () => {
      const elapsed = Date.now() - start;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const nextVal = Math.round(from + (to - from) * eased);
      currentRef.current = nextVal;
      setDisplayMinor(nextVal);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        currentRef.current = to;
        setDisplayMinor(to);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [minor, shouldAnimate, hidden]);

  useEffect(() => {
    if (prevHiddenRef.current === hidden) return;
    prevHiddenRef.current = hidden;
    if (!shouldAnimate) return;

    opacityAnim.setValue(0.2);
    translateYAnim.setValue(hidden ? -6 : 6);
    scaleAnim.setValue(0.95);

    Animated.parallel([
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 210,
        useNativeDriver: true,
      }),
      Animated.spring(translateYAnim, {
        toValue: 0,
        speed: 18,
        bounciness: 6,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        speed: 18,
        bounciness: 5,
        useNativeDriver: true,
      }),
    ]).start();
  }, [hidden, shouldAnimate, opacityAnim, translateYAnim, scaleAnim]);

  const color =
    tone === 'auto'
      ? minor > 0
        ? c.pos
        : minor < 0
          ? c.neg
          : c.text
      : tone === 'pos'
        ? c.pos
        : tone === 'neg'
          ? c.neg
          : tone === 'gold'
            ? c.gold
            : tone === 'muted'
              ? c.muted
              : c.text;

  const textEl = (
    <AText
      weight={weight}
      tabular
      style={[{ fontSize: size, color, letterSpacing: size >= 28 ? -0.9 : size >= 20 ? -0.4 : -0.1 }, style]}
      numberOfLines={1}
      adjustsFontSizeToFit={size >= 24}
      minimumFontScale={0.78}
    >
      {formatMoney(shouldAnimate ? displayMinor : minor, { currency, signed, decimals, hidden })}
    </AText>
  );

  if (!shouldAnimate) return textEl;

  return (
    <Animated.View
      style={{
        opacity: opacityAnim,
        transform: [{ translateY: translateYAnim }, { scale: scaleAnim }],
      }}
    >
      {textEl}
    </Animated.View>
  );
}

export const FinancialAmount = Money;
