// TEJAX brand constants - single source of truth (mirrors presets/tejax-brand.json)
export const BRAND = {
  black: '#050505',
  deep: '#0A0A0A',
  red: '#FF3030',
  white: '#FFFFFF',
  paper: '#F4F5F8',
  silver: '#C9CDD2',
  graphite: '#1A1B1E',
  grey: '#6B6F76',
  redGlow: 'rgba(255,48,48,0.45)',
  font: {
    display: '"Inter","Helvetica Neue","Liberation Sans",Arial,sans-serif',
    mono: '"JetBrains Mono","SF Mono","DejaVu Sans Mono",Menlo,Consolas,monospace',
  },
} as const;

export type ThemePalette = {
  isLight: boolean;
  bg: string;
  surface: string;
  ink: string;
  sub: string;
  muted: string;
  accent: string;
  glow: string;
  line: string;
  grid: string;
};

export function paletteFor(theme?: 'dark' | 'light'): ThemePalette {
  if (theme === 'light') {
    return {
      isLight: true,
      bg: BRAND.white,
      surface: BRAND.paper,
      ink: BRAND.black,
      sub: '#2A2D34',
      muted: BRAND.grey,
      accent: BRAND.red,
      glow: 'rgba(255,48,48,0.22)',
      line: 'rgba(5,5,5,0.18)',
      grid: 'rgba(5,5,5,0.22)',
    };
  }
  return {
    isLight: false,
    bg: BRAND.black,
    surface: BRAND.deep,
    ink: BRAND.white,
    sub: BRAND.silver,
    muted: BRAND.grey,
    accent: BRAND.red,
    glow: BRAND.redGlow,
    line: 'rgba(201,205,210,0.28)',
    grid: 'rgba(201,205,210,0.35)',
  };
}

export const rgba = (hex: string, a: number): string => {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
