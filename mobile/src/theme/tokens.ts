// Design tokens oficiais Bytea Finance / Bytea TechLab (claro + escuro).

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
  glassFallback: string;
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
  bg: '#f5f7fb',
  surface: '#ffffff',
  surface2: '#eef2f8',
  border: '#e2e8f0',
  text: '#0d1117',
  muted: '#64748b',
  mutedSoft: '#94a3b8',
  ink: '#0d1117',
  inkContrast: '#ffffff',
  accent: '#3d7bff',
  accent2: '#2563eb',
  accentContrast: '#ffffff',
  obsidianBg: '#111827',
  obsidianBorder: '#243044',
  glassFallback: 'rgba(255, 255, 255, 0.86)',
  coral: '#ef4444',
  amber: '#f59e0b',
  ok: '#16a34a',
  okSoft: '#dcfce7',
  danger: '#dc2626',
  dangerSoft: '#fee2e2',
  warn: '#d97706',
  warnSoft: '#fef3c7',
};

export const DARK_COLORS: ColorPalette = {
  bg: '#0d1117',
  surface: '#111827',
  surface2: '#1b2434',
  border: '#243044',
  text: '#f3f6fc',
  muted: '#94a3b8',
  mutedSoft: '#64748b',
  ink: '#f3f6fc',
  inkContrast: '#0d1117',
  accent: '#3d7bff',
  accent2: '#6094ff',
  accentContrast: '#ffffff',
  obsidianBg: '#161f30',
  obsidianBorder: '#2b3952',
  glassFallback: 'rgba(17, 24, 39, 0.84)',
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
