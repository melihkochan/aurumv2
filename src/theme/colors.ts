import { useUniwind } from 'uniwind';

export function useColors() {
  const { theme } = useUniwind();
  const dark = theme !== 'light';
  return {
    dark,
    bg: dark ? '#101113' : '#F5F2EA',
    surface: dark ? '#191A1D' : '#FFFEFA',
    surface2: dark ? '#222327' : '#EDE9DF',
    surface3: dark ? '#2A2B30' : '#E2DDD0',
    text: dark ? '#F3F1EB' : '#22221F',
    muted: dark ? '#92939A' : '#77766F',
    border: dark ? '#27282D' : '#E4DFD4',
    borderStrong: dark ? '#303136' : '#D4CEC0',
    gold: dark ? '#D6BD8A' : '#A9874F',
    goldSoft: dark ? 'rgba(214,189,138,0.12)' : 'rgba(169,135,79,0.12)',
    goldBorder: dark ? 'rgba(214,189,138,0.24)' : 'rgba(169,135,79,0.26)',
    onGold: dark ? '#14120E' : '#FFFEFA',
    pos: dark ? '#4DB68A' : '#2E8B67',
    posSoft: dark ? 'rgba(77,182,138,0.12)' : 'rgba(46,139,103,0.10)',
    neg: dark ? '#D96B6B' : '#C24D4D',
    negSoft: dark ? 'rgba(217,107,107,0.12)' : 'rgba(194,77,77,0.10)',
    warning: dark ? '#D9A05B' : '#B87D2F',
    warningSoft: dark ? 'rgba(217,160,91,0.12)' : 'rgba(184,125,47,0.10)',
    neutral: dark ? '#7B7C84' : '#8C8A82',
    placeholder: dark ? '#686970' : '#96948B',
    fx: dark ? '#6A9FD8' : '#3F73AA',
  };
}

export type Colors = ReturnType<typeof useColors>;

const TINTS = ['#D6BD8A', '#4DB68A', '#6A9FD8', '#C98BB9', '#9B8FD6', '#D99B66', '#52B2A8', '#D96B6B'];

/** Kategori / öğe id'sinden kararlı ve dingin bir vurgu rengi üretir. */
export function tintFor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return TINTS[h % TINTS.length]!;
}

export function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
