import type { ViewStyle } from 'react-native';

export function cardShadow(dark: boolean): ViewStyle {
  return dark
    ? {
        shadowColor: '#000000',
        shadowOpacity: 0.24,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      }
    : {
        shadowColor: '#22221F',
        shadowOpacity: 0.05,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 2 },
      };
}

export function barShadow(dark: boolean): ViewStyle {
  return dark
    ? {
        shadowColor: '#000000',
        shadowOpacity: 0.35,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: -2 },
      }
    : {
        shadowColor: '#22221F',
        shadowOpacity: 0.06,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: -2 },
      };
}
