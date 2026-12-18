// One place for the app's colors, so every page looks the same (and dark mode can come later from here).

export const colors = {
  bg: '#F5F7FB',
  card: '#FFFFFF',
  text: '#0F172A',
  text2: '#64748B',
  line: '#E5E9F2',
  accent: '#1E40AF',
  accentSoft: '#E8EEFC',
  chip: '#EEF1F6',
  red: '#DC2626',
  redSoft: '#FDECEC',
  redLine: '#FCA5A5',
  amber: '#B45309',
  amberSoft: '#FDF3E1',
  amberLine: '#FCD34D',
  green: '#059669',
  greenSoft: '#E3F6EF',
  healthy: '#10A97C',
};

/** Colors for "needs attention now", "keep an eye on it" and "all good". */
export const statusColors = {
  alert: { fg: colors.red, bg: colors.redSoft, line: colors.redLine },
  warn: { fg: colors.amber, bg: colors.amberSoft, line: colors.amberLine },
  ok: { fg: colors.green, bg: colors.greenSoft, line: colors.line },
} as const;

/** Wider than this, the app shows a side menu instead of the bottom bar. */
export const WIDE_SCREEN = 900;

/**
 * Text that may be all English (a brand like "Samsung") still lines up with the page:
 * right in Arabic and Hebrew, left in English.
 */
export const textDir = (rtl: boolean) => ({ writingDirection: rtl ? ('rtl' as const) : ('ltr' as const) });
