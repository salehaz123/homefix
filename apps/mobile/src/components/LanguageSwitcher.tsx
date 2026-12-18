import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { LANGUAGES } from '../i18n';
import { makeStyles } from '../theme';

/** Small corner control to switch between English, Arabic and Hebrew. */
export default function LanguageSwitcher() {
  const styles = useStyles();
  const { i18n } = useTranslation();

  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {LANGUAGES.map((lang) => {
        const active = i18n.language === lang.code;
        return (
          <Pressable
            key={lang.code}
            onPress={() => i18n.changeLanguage(lang.code)}
            style={[styles.chip, active && styles.chipActive]}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.text, active && styles.textActive]}>{lang.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  row: { flexDirection: 'row', gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: c.line2,
  },
  chipActive: { backgroundColor: c.primary, borderColor: c.primary },
  text: { fontSize: 13, color: c.textMid },
  textActive: { color: c.onPrimary, fontWeight: '600' },
}));
