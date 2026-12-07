import { Pressable, StyleSheet, View } from 'react-native';

/** On/off switch that looks the same on phones and on the website, left-to-right or right-to-left. */
export default function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Pressable
      onPress={() => onChange(!value)}
      style={[styles.track, value && styles.trackOn]}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      hitSlop={8}
    >
      <View style={[styles.thumb, value && styles.thumbOn]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: 46,
    height: 28,
    borderRadius: 14,
    padding: 3,
    backgroundColor: '#CBD5E1',
    flexDirection: 'row',
    justifyContent: 'flex-start',
  },
  trackOn: { backgroundColor: '#1E40AF', justifyContent: 'flex-end' },
  thumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF' },
  thumbOn: {},
});
