import { Platform } from 'react-native';

function color(_oklch: string, nativeHex: string) {
  return nativeHex;
}

export const colors = {
  ink: color('oklch(0.27 0.05 264)', '#16233f'),
  inkMuted: color('oklch(0.43 0.04 264)', '#45506a'),
  canvas: color('oklch(0.98 0.006 264)', '#f7f8fb'),
  surface: color('oklch(1 0 0)', '#ffffff'),
  border: color('oklch(0.89 0.018 264)', '#d9deea'),
  borderStrong: color('oklch(0.76 0.035 264)', '#b7c0d4'),
  yellow: color('oklch(0.88 0.17 96)', '#ffd84d'),
  yellowSoft: color('oklch(0.96 0.08 96)', '#fff6c8'),
  coral: color('oklch(0.66 0.19 30)', '#f05a47'),
  coralDark: color('oklch(0.54 0.18 30)', '#c84335'),
  coralSoft: color('oklch(0.96 0.035 30)', '#fff0ed'),
  teal: color('oklch(0.53 0.10 194)', '#087e8b'),
  tealSoft: color('oklch(0.96 0.025 194)', '#e8f7f6'),
  green: color('oklch(0.52 0.11 150)', '#287a4b'),
  greenSoft: color('oklch(0.95 0.035 150)', '#e8f5ed'),
  blue: color('oklch(0.49 0.18 266)', '#3157d5'),
  danger: color('oklch(0.55 0.19 27)', '#c93f35'),
  scrim: 'rgba(22, 35, 63, 0.48)',
};

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 18,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const radii = {
  small: 6,
  medium: 8,
  pill: 999,
};

export const fonts = {
  displayMedium: 'BricolageGrotesque_600SemiBold',
  displayBold: 'BricolageGrotesque_700Bold',
  body: 'InstrumentSans_400Regular',
  medium: 'InstrumentSans_500Medium',
  semibold: 'InstrumentSans_600SemiBold',
  bold: 'InstrumentSans_700Bold',
};

export const shadows = {
  card: Platform.select({
    web: { boxShadow: '0 8px 24px rgba(22, 35, 63, 0.08)' },
    default: {
      shadowColor: '#16233f',
      shadowOffset: { width: 0, height: 5 },
      shadowOpacity: 0.09,
      shadowRadius: 14,
      elevation: 3,
    },
  }),
};