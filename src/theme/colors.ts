import { useUniwind } from 'uniwind';

export function useColors() {
  const { theme } = useUniwind();
  const dark = theme !== 'light';
  return {
    dark,
    bg: dark ? '#101113' : '#F7EFE2',
    surface: dark ? '#191A1D' : '#FFFBF4',
    surface2: dark ? '#222327' : '#EFE3D0',
    surface3: dark ? '#2A2B30' : '#E4D2B8',
    text: dark ? '#F3F1EB' : '#3E2A1F',
    muted: dark ? '#92939A' : '#6B4426',
    border: dark ? '#27282D' : '#DFCEB8',
    borderStrong: dark ? '#303136' : '#C9B294',
    gold: dark ? '#D6BD8A' : '#9A5F31',
    goldSoft: dark ? 'rgba(214,189,138,0.12)' : 'rgba(160,103,58,0.13)',
    goldBorder: dark ? 'rgba(214,189,138,0.24)' : 'rgba(160,103,58,0.34)',
    onGold: dark ? '#14120E' : '#FFFBF4',
    pos: dark ? '#4DB68A' : '#1E7A56',
    posSoft: dark ? 'rgba(77,182,138,0.12)' : 'rgba(30,122,86,0.12)',
    neg: dark ? '#D96B6B' : '#B83B3B',
    negSoft: dark ? 'rgba(217,107,107,0.12)' : 'rgba(184,59,59,0.12)',
    warning: dark ? '#D9A05B' : '#9E631D',
    warningSoft: dark ? 'rgba(217,160,91,0.12)' : 'rgba(158,99,29,0.13)',
    neutral: dark ? '#7B7C84' : '#7D634E',
    placeholder: dark ? '#686970' : '#87674D',
    fx: dark ? '#6A9FD8' : '#2C5E96',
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
