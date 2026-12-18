import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useTranslation } from 'react-i18next';
import { makeStyles } from '../theme';

// Phone version (Android / iOS). The website uses DateField.web.tsx instead.

type Props = { label: string; value: string; onChange: (value: string) => void };

const toYmd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const fromYmd = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return s ? new Date(y, m - 1, d) : new Date();
};

/** Tap to pick a date from a calendar. Value is "YYYY-MM-DD" or "" (no date). */
export default function DateField({ label, value, onChange }: Props) {
  const styles = useStyles();
  const { t } = useTranslation();
  const [showIos, setShowIos] = useState(false);

  function open() {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: fromYmd(value),
        mode: 'date',
        onChange: (event, date) => event.type === 'set' && date && onChange(toYmd(date)),
      });
    } else {
      setShowIos((s) => !s);
    }
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        <Pressable style={styles.input} onPress={open} accessibilityRole="button" accessibilityLabel={label}>
          <Text style={value ? styles.value : styles.placeholder}>{value || t('common.pickDate')}</Text>
        </Pressable>
        {value ? (
          <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel={t('common.clear')}>
            <Text style={styles.clear}>✕</Text>
          </Pressable>
        ) : null}
      </View>
      {showIos && (
        <DateTimePicker
          value={fromYmd(value)}
          mode="date"
          display="inline"
          onChange={(_event, date) => {
            if (date) onChange(toYmd(date));
            setShowIos(false);
          }}
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  wrap: { flex: 1 },
  label: { fontSize: 13, fontWeight: '600', color: c.textMid, marginBottom: 4, textAlign: 'auto' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: c.line2,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: c.card2,
  },
  value: { fontSize: 15, color: c.text },
  placeholder: { fontSize: 15, color: c.text3 },
  clear: { fontSize: 16, color: c.text2, padding: 4 },
}));
