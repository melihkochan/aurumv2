import { Eye, EyeOff, Pencil, Share2 } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { Animated, Pressable, Share, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { AText } from '@/components/ui/AText';
import { Money } from '@/components/ui/Money';
import type { Account } from '@/domain/types';
import { tap } from '@/lib/haptics';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';

interface BankCardSleeveProps {
  account: Account;
  balanceMinor: number;
  globalHidden?: boolean;
  profileName?: string;
  onOpenDetail: () => void;
  onEdit: () => void;
}

export function BankCardSleeve({
  account,
  balanceMinor,
  globalHidden = false,
  profileName,
  onOpenDetail,
  onEdit,
}: BankCardSleeveProps) {
  const c = useColors();
  const [popped, setPopped] = useState(false);
  const [localMasked, setLocalMasked] = useState(false);
  const slideAnim = useRef(new Animated.Value(0)).current;

  const isHidden = globalHidden || localMasked;
  const accent = account.cardColor ?? '#1E7A56';
  const holder = (account.holderName || profileName || 'AURUM').toLocaleUpperCase('tr-TR');
  const bankLabel = account.bankName || account.name;
  const last4 = account.last4?.replace(/\D/g, '').slice(-4) || '0000';
  const kindBadge = account.kind === 'card' ? 'KART' : account.kind === 'bank' ? 'BANKA' : 'NAKİT';

  const togglePop = () => {
    tap();
    const next = !popped;
    setPopped(next);
    Animated.spring(slideAnim, {
      toValue: next ? 1 : 0,
      useNativeDriver: true,
      speed: 14,
      bounciness: 6,
    }).start();
  };

  const translateY = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -58],
  });

  const handleShareIban = async () => {
    if (!account.iban) return;
    await Share.share({ message: `${bankLabel} IBAN:\n${account.iban}` });
  };

  return (
    <View style={{ width: 298, paddingTop: 64, paddingBottom: 4 }}>
      <Pressable onPress={togglePop} style={{ position: 'relative' }}>
        {/* Inner Physical Bank Card (slides smoothly UP out of the stitched pocket) */}
        <Animated.View
          style={{
            marginHorizontal: 10,
            height: 174,
            borderRadius: 18,
            overflow: 'hidden',
            backgroundColor: '#191C22',
            borderWidth: 1,
            borderColor: popped ? accent : 'rgba(255,255,255,0.12)',
            padding: 15,
            justifyContent: 'space-between',
            zIndex: 1,
            transform: [{ translateY }],
          }}
        >
          {/* Decorative concentric arcs & brand glow */}
          <Svg style={StyleSheet.absoluteFill} viewBox="0 0 280 174" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id={`cardBg-${account.id}`} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#16181D" stopOpacity="1" />
                <Stop offset="0.6" stopColor="#232730" stopOpacity="1" />
                <Stop offset="1" stopColor={accent} stopOpacity="0.42" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="280" height="174" fill={`url(#cardBg-${account.id})`} />
            {[46, 72, 98, 124, 150, 176].map((r) => (
              <Circle
                key={r}
                cx="30"
                cy="160"
                r={r}
                stroke={accent}
                strokeWidth="1"
                strokeOpacity="0.22"
                fill="none"
              />
            ))}
          </Svg>

          {/* Top Row: Holder + Last4 + Metallic EMV Chip */}
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flex: 1, gap: 4 }}>
              <AText
                weight="bold"
                style={{ fontSize: 10, letterSpacing: 1.8, color: 'rgba(255,255,255,0.72)' }}
                numberOfLines={1}
              >
                {holder}
              </AText>
              <AText weight="semibold" style={{ fontSize: 11.5, letterSpacing: 1.6, color: 'rgba(255,255,255,0.9)' }}>
                {isHidden ? '•••• •••• •••• ••••' : `•••• •••• •••• ${last4}`}
              </AText>
              <AText weight="medium" style={{ fontSize: 10.5, color: accent }} numberOfLines={1}>
                {account.name}
              </AText>
            </View>

            {/* EMV Chip SVG */}
            <Svg width={34} height={26} viewBox="0 0 38 28">
              <Defs>
                <LinearGradient id={`chip-${account.id}`} x1="0" y1="0" x2="38" y2="28" gradientUnits="userSpaceOnUse">
                  <Stop offset="0" stopColor="#F5EFE2" />
                  <Stop offset="0.5" stopColor="#D6C29F" />
                  <Stop offset="1" stopColor="#9E8963" />
                </LinearGradient>
              </Defs>
              <Rect x="1" y="1" width="36" height="26" rx="5" fill={`url(#chip-${account.id})`} stroke="#7A6845" strokeWidth="1.2" />
              <Path d="M13 1V27M25 1V27M1 10H13M25 10H37M1 18H13M25 18H37M13 14H25" stroke="#6E5D40" strokeWidth="1" strokeOpacity="0.6" />
            </Svg>
          </View>

          {/* Lower Card Face (exposed when popped out of pocket) */}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)', paddingTop: 8 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <AText style={{ fontSize: 9.5, color: 'rgba(255,255,255,0.58)' }}>
                BAKİYE · {account.currency}
              </AText>
              <Money
                minor={balanceMinor}
                currency={account.currency}
                size={17}
                weight="bold"
                style={{ color: balanceMinor < 0 ? '#FF8080' : '#FFFFFF' }}
              />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {account.iban ? (
                <Pressable
                  onPress={() => void handleShareIban()}
                  style={{ padding: 6, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.14)' }}
                >
                  <Share2 size={12} color="#FFFFFF" />
                </Pressable>
              ) : null}
              <Pressable
                onPress={onEdit}
                style={{ padding: 6, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.14)' }}
              >
                <Pencil size={12} color="#FFFFFF" />
              </Pressable>
              <Pressable
                onPress={onOpenDetail}
                style={{
                  paddingHorizontal: 9,
                  paddingVertical: 5,
                  borderRadius: 8,
                  backgroundColor: accent,
                }}
              >
                <AText weight="bold" style={{ fontSize: 10.5, color: '#FFFFFF' }}>
                  Detay
                </AText>
              </Pressable>
            </View>
          </View>
        </Animated.View>

        {/* Front Stitched Wave-Cutout Pocket */}
        <View
          style={{
            marginTop: -82,
            height: 112,
            borderBottomLeftRadius: RADIUS.xl,
            borderBottomRightRadius: RADIUS.xl,
            overflow: 'hidden',
            zIndex: 2,
          }}
        >
          <Svg width="100%" height={112} viewBox="0 0 320 112" preserveAspectRatio="none">
            <Path
              d="M 0 18 C 0 10, 7 7, 15 7 L 82 7 C 118 7, 132 46, 160 46 C 188 46, 202 7, 238 7 L 305 7 C 313 7, 320 10, 320 18 L 320 112 L 0 112 Z"
              fill={c.surface}
              stroke={c.border}
              strokeWidth="1.5"
            />
            <Path
              d="M 7 20 C 7 15, 11 13, 17 13 L 82 13 C 115 13, 130 52, 160 52 C 190 52, 205 13, 238 13 L 303 13 C 309 13, 313 15, 313 20 L 313 105 L 7 105 Z"
              fill="none"
              stroke={c.muted}
              strokeOpacity="0.45"
              strokeWidth="1.3"
              strokeDasharray="4,4"
            />
          </Svg>

          {/* Pocket Overlay Labels */}
          <View
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              paddingHorizontal: 18,
              paddingTop: 14,
              paddingBottom: 14,
              justifyContent: 'space-between',
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
              <Pressable
                onPress={() => {
                  tap();
                  setLocalMasked((m) => !m);
                }}
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  backgroundColor: c.surface2,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {isHidden ? <EyeOff size={12} color={c.muted} /> : <Eye size={12} color={c.muted} />}
              </Pressable>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <View style={{ alignItems: 'flex-end' }}>
                  <AText weight="bold" muted style={{ fontSize: 8.5, letterSpacing: 1 }}>
                    SKT
                  </AText>
                  <AText weight="bold" tabular style={{ fontSize: 11 }}>
                    {isHidden ? '••/••' : account.expiry || '••/••'}
                  </AText>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <AText weight="bold" muted style={{ fontSize: 8.5, letterSpacing: 1 }}>
                    TÜR
                  </AText>
                  <AText weight="bold" style={{ fontSize: 10.5, color: accent }}>
                    {kindBadge}
                  </AText>
                </View>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
              <AText weight="bold" style={{ fontSize: 13.5, flex: 1 }} numberOfLines={1}>
                {bankLabel}
              </AText>
              <AText weight="semibold" muted style={{ fontSize: 11 }}>
                {isHidden ? '•••• ••••' : `•••• ${last4}`}
              </AText>
            </View>
          </View>
        </View>
      </Pressable>
    </View>
  );
}
