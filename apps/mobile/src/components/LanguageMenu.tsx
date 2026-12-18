import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { LANGUAGES } from '../i18n';
import { makeStyles, useColors } from '../theme';
import { Icon } from './Icon';

/** 🌐 button for small screens: opens a short list of the three languages. */
export default function LanguageMenu() {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const current = LANGUAGES.find((l) => l.code === i18n.language) ?? LANGUAGES[0];

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel={t('language.choose')}
      >
        <Icon name="globe-outline" size={19} color={colors.text} />
        <Text style={styles.code}>{current.label}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.dim} onPress={() => setOpen(false)}>
          <View style={styles.card} accessibilityRole="radiogroup">
            <Text style={styles.title}>{t('language.choose')}</Text>
            {LANGUAGES.map((lang) => {
              const active = lang.code === i18n.language;
              return (
                <Pressable
                  key={lang.code}
                  style={[styles.option, active && styles.optionActive]}
                  onPress={() => {
                    i18n.changeLanguage(lang.code);
                    setOpen(false);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.optionText, active && styles.optionTextActive]}>{lang.label}</Text>
                  {active && <Icon name="checkmark" size={20} color={colors.accent} />}
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const useStyles = makeStyles((c) => ({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 38,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.card,
  },
  code: { fontSize: 13, fontWeight: '600', color: c.text },
  dim: { flex: 1, backgroundColor: c.overlay, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: c.card, borderRadius: 20, padding: 16, width: '100%', maxWidth: 320, gap: 6 },
  title: { fontSize: 17, fontWeight: '700', color: c.text, marginBottom: 4, textAlign: 'auto' },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  optionActive: { backgroundColor: c.accentSoft },
  optionText: { fontSize: 16, color: c.text },
  optionTextActive: { color: c.accent, fontWeight: '700' },
}));
