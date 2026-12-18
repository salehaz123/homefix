import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { getItem, setItem } from '../lib/storage';
import { palettes, ThemeContext, type ThemeChoice } from '../theme';

const KEY = 'theme';
const isChoice = (v: unknown): v is ThemeChoice => v === 'system' || v === 'light' || v === 'dark';

/** On the website the saved choice can be read right away, so the page never flashes white. */
function savedOnWeb(): ThemeChoice {
  if (Platform.OS !== 'web') return 'system';
  try {
    const v = localStorage.getItem(KEY);
    return isChoice(v) ? v : 'system';
  } catch {
    return 'system';
  }
}

/** Light or dark mode for the whole app; remembers the user's choice. */
export default function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [choice, setChoiceState] = useState<ThemeChoice>(savedOnWeb);

  useEffect(() => {
    if (Platform.OS !== 'web') getItem(KEY).then((v) => isChoice(v) && setChoiceState(v));
  }, []);

  const scheme = choice === 'system' ? (system === 'dark' ? 'dark' : 'light') : choice;
  const c = palettes[scheme];

  // The browser's own parts (page background, scroll bars, date pickers) follow too.
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.style.colorScheme = scheme;
      document.documentElement.style.backgroundColor = c.bg;
      document.body.style.backgroundColor = c.bg;
    }
  }, [scheme, c]);

  const value = useMemo(
    () => ({
      c,
      choice,
      setChoice: (next: ThemeChoice) => {
        setChoiceState(next);
        setItem(KEY, next);
      },
    }),
    [c, choice],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
