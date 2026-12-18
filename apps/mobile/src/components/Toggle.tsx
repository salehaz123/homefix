import { Pressable, View } from 'react-native';
import { makeStyles } from '../theme';

/** On/off switch that looks the same on phones and on the website, left-to-right or right-to-left. */
export default function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const styles = useStyles();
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

const useStyles = makeStyles((c) => ({
  track: {
    width: 46,
    height: 28,
    borderRadius: 14,
    padding: 3,
    backgroundColor: c.line2,
    flexDirection: 'row',
    justifyContent: 'flex-start',
  },
  trackOn: { backgroundColor: c.primary, justifyContent: 'flex-end' },
  thumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF' },
  thumbOn: {},
}));
