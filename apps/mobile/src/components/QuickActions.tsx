import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { colors } from '../theme';
import { Icon, type IconName } from './Icon';

type Action = { key: string; icon: IconName; color: string; href: Href; main?: boolean };

const ACTIONS: Action[] = [
  { key: 'ask', icon: 'chatbubble-ellipses-outline', color: colors.accent, href: '/assistant', main: true },
  { key: 'addAppliance', icon: 'add-circle-outline', color: colors.accent, href: '/appliances/new' },
  { key: 'reportFault', icon: 'construct-outline', color: colors.red, href: '/repairs/new' },
  { key: 'addReminder', icon: 'alarm-outline', color: colors.green, href: '/maintenance/new' },
  { key: 'nightCheck', icon: 'moon-outline', color: '#6D28D9', href: '/night-check' },
  { key: 'guides', icon: 'book-outline', color: colors.amber, href: '/knowledge' },
];

/** The sheet that opens from the + button: everything you do often, one tap away. */
export default function QuickActions({ open, onClose }: { open: boolean; onClose: () => void }) {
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
              <Icon name={a.icon} size={26} color={a.color} />
              <Text style={[styles.itemText, a.main && { color: colors.accent }]}>{t(`quick.${a.key}`)}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dim: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)' },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 16,
    paddingTop: 10,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  grab: { width: 42, height: 5, borderRadius: 3, backgroundColor: '#CBD5E1', alignSelf: 'center', marginBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  title: { fontSize: 18, fontWeight: '700', color: colors.text },
  close: { padding: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  item: {
    flexBasis: '47%',
    flexGrow: 1,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  itemMain: { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft },
  itemText: { fontSize: 14, fontWeight: '600', color: colors.text, textAlign: 'auto' },
});
