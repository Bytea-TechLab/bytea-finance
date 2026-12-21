// Design tokens nativos sincronizados com docs/design-tokens.md (claro + escuro).

export interface ColorPalette {
  bg: string;
  surface: string;
  surface2: string;
  border: string;
  text: string;
  muted: string;
  mutedSoft: string;
  ink: string;
  inkContrast: string;
  accent: string;
  accent2: string;
  accentContrast: string;
  obsidianBg: string;
  obsidianBorder: string;
  coral: string;
  amber: string;
  ok: string;
  okSoft: string;
  danger: string;
  dangerSoft: string;
  warn: string;
  warnSoft: string;
}

export const LIGHT_COLORS: ColorPalette = {
  bg: '#f5f6fa',
  surface: '#ffffff',
  surface2: '#f3f4f8',
  border: '#e8ebf0',
  text: '#0e1015',
  muted: '#6b7280',
  mutedSoft: '#9ca3af',
  ink: '#0e1015',
  inkContrast: '#ffffff',
  accent: '#6e46ff',
  accent2: '#845bff',
  accentContrast: '#ffffff',
  obsidianBg: '#14171f',
  obsidianBorder: '#262b38',
  coral: '#f0442c',
  amber: '#f7b928',
  ok: '#16a34a',
  okSoft: '#dcfce7',
  danger: '#dc2626',
  dangerSoft: '#fee2e2',
  warn: '#d97706',
  warnSoft: '#fef3c7',
};

export const DARK_COLORS: ColorPalette = {
  bg: '#0b0d12',
  surface: '#141720',
  surface2: '#1e2230',
  border: '#272c3d',
  text: '#f3f4f6',
  muted: '#9ca3af',
  mutedSoft: '#6b7280',
  ink: '#f3f4f6',
  inkContrast: '#0e1015',
  accent: '#7c5cff',
  accent2: '#9478ff',
  accentContrast: '#ffffff',
  obsidianBg: '#1b1f2c',
  obsidianBorder: '#2e3447',
  coral: '#f87171',
  amber: '#fbbf24',
  ok: '#34d399',
  okSoft: 'rgba(52, 211, 153, 0.16)',
  danger: '#f87171',
  dangerSoft: 'rgba(248, 113, 113, 0.16)',
  warn: '#fbbf24',
  warnSoft: 'rgba(251, 191, 36, 0.16)',
};

export const RADIUS = {
  sm: 12,
  md: 18,
  lg: 22,
  pill: 999,
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
};
