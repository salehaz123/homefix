import { Modal, Pressable, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { makeStyles, useColors, type Palette } from '../theme';
import { Icon, type IconName } from './Icon';

type Action = { key: string; icon: IconName; color: keyof Pick<Palette, 'accent' | 'danger' | 'ok' | 'violet' | 'warn'>; href: Href; main?: boolean };

const ACTIONS: Action[] = [
  { key: 'ask', icon: 'chatbubble-ellipses-outline', color: 'accent', href: '/assistant', main: true },
  { key: 'addAppliance', icon: 'add-circle-outline', color: 'accent', href: '/appliances/new' },
  { key: 'reportFault', icon: 'construct-outline', color: 'danger', href: '/repairs/new' },
  { key: 'addReminder', icon: 'alarm-outline', color: 'ok', href: '/maintenance/new' },
  { key: 'nightCheck', icon: 'moon-outline', color: 'violet', href: '/night-check' },
  { key: 'guides', icon: 'book-outline', color: 'warn', href: '/knowledge' },
];

/** The sheet that opens from the + button: everything you do often, one tap away. */
export default function QuickActions({ open, onClose }: { open: boolean; onClose: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  function go(href: Href) {
    onClose();
    router.push(href);
  }

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.dim} onPress={onClose} accessibilityLabel={t('quick.close')} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View style={styles.grab} />
        <View style={styles.head}>
          <Text style={styles.title}>{t('quick.title')}</Text>
          <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel={t('quick.close')}>
            <Icon name="close" size={22} color={colors.text2} />
          </Pressable>
        </View>
        <View style={styles.grid}>
          {ACTIONS.map((a) => (
            <Pressable
              key={a.key}
              style={[styles.item, a.main && styles.itemMain]}
              onPress={() => go(a.href)}
              accessibilityRole="button"
            >
              <Icon name={a.icon} size={26} color={colors[a.color]} />
              <Text style={[styles.itemText, a.main && { color: 'accent' }]}>{t(`quick.${a.key}`)}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((c) => ({
  dim: { flex: 1, backgroundColor: c.overlay },
  sheet: {
    backgroundColor: c.card,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 16,
    paddingTop: 10,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  grab: { width: 42, height: 5, borderRadius: 3, backgroundColor: c.line2, alignSelf: 'center', marginBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  title: { fontSize: 18, fontWeight: '700', color: c.text },
  close: { padding: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  item: {
    flexBasis: '47%',
    flexGrow: 1,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  itemMain: { backgroundColor: c.accentSoft, borderColor: c.accentSoft },
  itemText: { fontSize: 14, fontWeight: '600', color: c.text, textAlign: 'auto' },
}));
