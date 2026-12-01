import { StyleSheet, Text, View } from 'react-native';

// Website version: the browser's own calendar (<input type="date">).
// Phones use DateField.tsx instead — Expo picks the right file automatically.

type Props = { label: string; value: string; onChange: (value: string) => void };

export default function DateField({ label, value, onChange }: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <input
        type="date"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          border: '1px solid #CBD5E1',
          borderRadius: 10,
          padding: '10px 12px',
          fontSize: 15,
          backgroundColor: '#F8FAFC',
          color: '#0F172A',
          fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
          width: '100%',
          boxSizing: 'border-box',
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  label: { fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 4, textAlign: 'auto' },
});
