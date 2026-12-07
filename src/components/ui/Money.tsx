import React from 'react';
import type { TextStyle } from 'react-native';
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
  style,
}: MoneyProps) {
  const hidden = useAurum((s) => s.profile.hideBalances);
  const c = useColors();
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

  return (
    <AText
      weight={weight}
      tabular
      style={[{ fontSize: size, color, letterSpacing: size >= 28 ? -0.9 : size >= 20 ? -0.4 : -0.1 }, style]}
      numberOfLines={1}
    >
      {formatMoney(minor, { currency, signed, decimals, hidden })}
    </AText>
  );
}

export const FinancialAmount = Money;
