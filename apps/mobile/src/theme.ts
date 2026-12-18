// One place for the app's colors, in a light and a dark version, so every page looks the same
// and switching to dark mode changes the whole app at once.

import { createContext, useContext } from 'react';
import { StyleSheet } from 'react-native';

const lightPalette = {
  scheme: 'light' as 'light' | 'dark',
  bg: '#F5F7FB',
  card: '#FFFFFF',
  /** Slightly darker than a card: inputs, rows inside a card. */
  card2: '#F8FAFC',
  text: '#0F172A',
  textMid: '#334155',
  text2: '#64748B',
  text3: '#94A3B8',
  line: '#E5E9F2',
  line2: '#CBD5E1',
  /** Filled buttons. */
  primary: '#1E40AF',
  onPrimary: '#FFFFFF',
  /** Links and blue text. */
  accent: '#1E40AF',
  accentSoft: '#E8EEFC',
  accentLine: '#93C5FD',
  chip: '#EEF1F6',
  danger: '#B91C1C',
  dangerSolid: '#B91C1C',
  dangerText: '#991B1B',
  dangerSoft: '#FDECEC',
  dangerLine: '#FCA5A5',
  warn: '#B45309',
  warnSolid: '#D97706',
  warnText: '#92400E',
  warnSoft: '#FDF3E1',
  warnLine: '#FCD34D',
  ok: '#059669',
  okSolid: '#16A34A',
  okText: '#166534',
  okSoft: '#E3F6EF',
  okLine: '#86EFAC',
  infoText: '#3730A3',
  infoSoft: '#E0E7FF',
  violet: '#6D28D9',
  healthy: '#10A97C',
  overlay: 'rgba(15,23,42,0.45)',
  skeleton: '#E7ECF3',
};

export type Palette = typeof lightPalette;

const darkPalette: Palette = {
  scheme: 'dark',
  bg: '#0B1220',
  card: '#131C2F',
  card2: '#0F1728',
  text: '#E8EDF6',
  textMid: '#C4CDDC',
  text2: '#95A2B8',
  text3: '#69778F',
  line: '#223050',
  line2: '#31426A',
  primary: '#3B69E6',
  onPrimary: '#FFFFFF',
  accent: '#8DB0FF',
  accentSoft: '#172447',
  accentLine: '#3A5BA8',
  chip: '#1A2541',
  danger: '#F87171',
  dangerSolid: '#C2322E',
  dangerText: '#FCA5A5',
  dangerSoft: '#3A171B',
  dangerLine: '#7F2D2D',
  warn: '#FBBF24',
  warnSolid: '#B45309',
  warnText: '#FCD34D',
  warnSoft: '#33260C',
  warnLine: '#7A5A14',
  ok: '#34D399',
  okSolid: '#15803D',
  okText: '#86EFAC',
  okSoft: '#0F2C22',
  okLine: '#1F5A40',
  infoText: '#A5B4FC',
  infoSoft: '#1E2552',
  violet: '#B79CFF',
  healthy: '#0E8F6A',
  overlay: 'rgba(0,0,0,0.6)',
  skeleton: '#1C2740',
};

export const palettes = { light: lightPalette, dark: darkPalette };

/** "Needs attention now", "keep an eye on it" and "all good". */
export const statusColorsOf = (c: Palette) =>
  ({
    alert: { fg: c.danger, bg: c.dangerSoft, line: c.dangerLine },
    warn: { fg: c.warn, bg: c.warnSoft, line: c.warnLine },
    ok: { fg: c.ok, bg: c.okSoft, line: c.line },
  }) as const;

/** The user's choice: follow the phone, or always light / always dark. */
export type ThemeChoice = 'system' | 'light' | 'dark';

type ThemeState = { c: Palette; choice: ThemeChoice; setChoice: (choice: ThemeChoice) => void };

export const ThemeContext = createContext<ThemeState>({ c: lightPalette, choice: 'system', setChoice: () => {} });

export const useTheme = () => useContext(ThemeContext);
export const useColors = () => useContext(ThemeContext).c;

/**
 * Styles that follow light / dark mode:
 *   const useStyles = makeStyles((c) => ({ box: { backgroundColor: c.card } }));
 *   const styles = useStyles(); // inside the component
 * Each palette's styles are made once and reused.
 */
type Styles = Parameters<typeof StyleSheet.create>[0];

export function makeStyles<S extends Styles>(make: (c: Palette) => S) {
  const made = new Map<Palette, Readonly<S>>();
  return function useStyles(): Readonly<S> {
    const c = useColors();
    const ready = made.get(c);
    if (ready) return ready;
    const styles = StyleSheet.create(make(c));
    made.set(c, styles);
    return styles;
  };
}

/** Wider than this, the app shows a side menu instead of the bottom bar. */
export const WIDE_SCREEN = 900;

/**
 * Text that may be all English (a brand like "Samsung") still lines up with the page:
 * right in Arabic and Hebrew, left in English.
 */
export const textDir = (rtl: boolean) => ({ writingDirection: rtl ? ('rtl' as const) : ('ltr' as const) });

export const useStatusColors = () => statusColorsOf(useColors());
