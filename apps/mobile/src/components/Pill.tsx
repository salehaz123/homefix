import { Text, View } from 'react-native';

import { makeStyles, useColors, type Palette } from '../theme';
import { Icon, type IconName } from './Icon';

export type Tone = 'danger' | 'warn' | 'ok' | 'info' | 'neutral' | 'accent';

const TONES: Record<Tone, (c: Palette) => { fg: string; bg: string }> = {
  danger: (c) => ({ fg: c.dangerText, bg: c.dangerSoft }),
  warn: (c) => ({ fg: c.warnText, bg: c.warnSoft }),
  ok: (c) => ({ fg: c.okText, bg: c.okSoft }),
  info: (c) => ({ fg: c.infoText, bg: c.infoSoft }),
  neutral: (c) => ({ fg: c.text2, bg: c.chip }),
  accent: (c) => ({ fg: c.accent, bg: c.accentSoft }),
};

/** Small rounded label with a color that says how urgent something is. */
export default function Pill({ label, tone, icon }: { label: string; tone: Tone; icon?: IconName }) {
  const styles = useStyles();
  const { fg, bg } = TONES[tone](useColors());
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {icon && <Icon name={icon} size={13} color={fg} />}
      <Text style={[styles.text, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    maxWidth: '100%',
  },
  text: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
}));
