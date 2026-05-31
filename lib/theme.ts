export const LIGHT_THEME = {
  bg: '#FFFFFF',
  surface: '#F3F4F6',
  surfaceAlt: '#EBEBF0',
  border: '#E5E7EB',
  borderLight: '#F0F1F5',
  accent: '#F97316',
  accentDim: '#F9731618',
  text: '#120D07',
  textSub: '#475569',
  textMuted: '#64748B',
};

export const DARK_THEME = {
  bg: '#120D07',
  surface: '#1C1208',
  surfaceAlt: '#261A0A',
  border: '#332010',
  borderLight: '#3D2A14',
  accent: '#F97316',
  accentDim: '#F9731618',
  text: '#FFFFFF',
  textSub: '#CBD5E1',
  textMuted: '#94A3B8',
};

export type ColorScheme = typeof DARK_THEME;

export const getTheme = (isDark: boolean): ColorScheme => {
  return isDark ? DARK_THEME : LIGHT_THEME;
};