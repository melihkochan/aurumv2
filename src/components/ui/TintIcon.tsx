import {
  Banknote,
  Bus,
  CircleDot,
  Clapperboard,
  Coins,
  CreditCard,
  Fuel,
  Gem,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Laptop,
  Landmark,
  Plane,
  Repeat,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Target,
  Undo2,
  Utensils,
  Wallet,
  Zap,
  Car,
  type LucideIcon,
} from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';
import { tintFor, withAlpha } from '@/theme/colors';

const ICONS: Record<string, LucideIcon> = {
  Banknote,
  Laptop,
  Gift,
  Undo2,
  Home,
  ShoppingCart,
  Zap,
  Bus,
  Fuel,
  Utensils,
  Clapperboard,
  HeartPulse,
  ShoppingBag,
  Repeat,
  CreditCard,
  GraduationCap,
  Circle: CircleDot,
  Plane,
  Smartphone,
  ShieldCheck,
  Car,
  Gem,
  Target,
  Coins,
  Wallet,
  Landmark,
};

export const GOAL_ICONS = ['Plane', 'Smartphone', 'ShieldCheck', 'Home', 'Car', 'Gem', 'GraduationCap', 'Target'];

export function iconFor(name: string): LucideIcon {
  return ICONS[name] ?? CircleDot;
}

interface TintIconProps {
  name: string;
  /** Renk için id (verilmezse name) */
  colorKey?: string;
  color?: string;
  size?: number;
  box?: number;
  radius?: number;
}

/** İnce kenarlıklı dingin fintech kategori ikonu. */
export function TintIcon({ name, colorKey, color, size = 17, box = 38, radius = 12 }: TintIconProps) {
  const Icon = iconFor(name);
  const tint = color ?? tintFor(colorKey ?? name);
  return (
    <View
      style={{
        width: box,
        height: box,
        borderRadius: radius,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: withAlpha(tint, 0.11),
        borderWidth: 1,
        borderColor: withAlpha(tint, 0.18),
      }}
    >
      <Icon size={size} color={tint} strokeWidth={1.75} />
    </View>
  );
}

export const CategoryIcon = TintIcon;
