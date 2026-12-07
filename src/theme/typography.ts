import type { TextStyle } from 'react-native';

export type Weight = 'regular' | 'medium' | 'semibold' | 'bold' | 'extrabold';

export const FONT_FAMILY: Record<Weight, string> = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extrabold: 'Manrope_800ExtraBold',
};

export type TypeVariant = 'display' | 'h1' | 'h2' | 'h3' | 'body' | 'secondary' | 'caption';

export const TYPE_SCALE: Record<TypeVariant, Pick<TextStyle, 'fontSize' | 'lineHeight' | 'letterSpacing'>> = {
  display: { fontSize: 40, lineHeight: 46, letterSpacing: -1.1 },
  h1: { fontSize: 30, lineHeight: 36, letterSpacing: -0.65 },
  h2: { fontSize: 24, lineHeight: 30, letterSpacing: -0.4 },
  h3: { fontSize: 19, lineHeight: 25, letterSpacing: -0.25 },
  body: { fontSize: 15, lineHeight: 22, letterSpacing: -0.1 },
  secondary: { fontSize: 13, lineHeight: 18, letterSpacing: 0 },
  caption: { fontSize: 11.5, lineHeight: 16, letterSpacing: 0.1 },
};
