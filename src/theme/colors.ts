export const colors = {
  navy: '#0B1F3A',
  blue: '#1769D2',
  venice: '#16587B',
  rock: '#84B3CE',
  merino: '#F5EEDD',
  white: '#FFFFFF',
  paper: '#FAF9F6',
  mist: '#F3F6FA',
  textSecondary: '#4A5568',
  border: '#CBD5E1',
  night: '#0D1117',
  nightSurface: '#161B22',
  nightText: '#E6EDF3',
} as const;

export type ReaderTheme = 'light' | 'sepia' | 'blue-night' | 'dark';

export const readerThemes: Record<ReaderTheme, { background: string; text: string; surface: string }> = {
  light: { background: colors.white, text: colors.navy, surface: colors.paper },
  sepia: { background: colors.merino, text: '#3D3428', surface: '#EEE4CF' },
  'blue-night': { background: colors.navy, text: '#E8F1F7', surface: '#122B47' },
  dark: { background: colors.night, text: colors.nightText, surface: colors.nightSurface },
};
