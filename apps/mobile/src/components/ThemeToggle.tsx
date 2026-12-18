import { Pressable, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { makeStyles, useTheme } from '../theme';
import { Icon } from './Icon';

/** Moon / sun button: switches the whole app between light and dark. `wide` also shows the words. */
export default function ThemeToggle({ wide = false }: { wide?: boolean }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const { c, setChoice } = useTheme();
  const dark = c.scheme === 'dark';
  const label = dark ? t('theme.toLight') : t('theme.toDark');

  return (
    <Pressable
      onPress={() => setChoice(dark ? 'light' : 'dark')}
      style={wide ? styles.row : styles.button}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Icon name={dark ? 'sunny-outline' : 'moon-outline'} size={wide ? 20 : 19} color={wide ? c.text2 : c.text} />
      {wide && <Text style={styles.text}>{label}</Text>}
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  button: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12 },
  text: { flex: 1, fontSize: 15, color: c.text, textAlign: 'auto' },
}));
