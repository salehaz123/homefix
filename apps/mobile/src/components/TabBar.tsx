import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { TAB_ITEMS, type NavItem } from '../lib/navigation';
import { colors } from '../theme';
import { Icon } from './Icon';

/** Phone bottom bar: Home, Appliances, (+), Maintenance, Repairs. */
export default function TabBar({ onPlus }: { onPlus: () => void }) {
  const { t } = useTranslation();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const [a, b, c, d] = TAB_ITEMS;

  const tab = (item: NavItem) => {
    const active = item.match(path);
    return (
      <Pressable
        key={item.key}
        style={styles.tab}
        onPress={() => router.navigate(item.href)}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        accessibilityLabel={t(`tabs.${item.key}`)}
      >
        <Icon name={active ? item.iconActive : item.icon} size={23} color={active ? colors.accent : colors.text2} />
        <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
          {t(`tabs.${item.key}`)}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]} accessibilityRole="tablist">
      {tab(a)}
      {tab(b)}
      <View style={styles.tab}>
        <Pressable onPress={onPlus} style={styles.plus} accessibilityRole="button" accessibilityLabel={t('quick.open')}>
          <Icon name="add" size={30} color="#FFFFFF" />
        </Pressable>
      </View>
      {tab(c)}
      {tab(d)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 6,
  },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
  label: { fontSize: 11, color: colors.text2 },
  labelActive: { color: colors.accent, fontWeight: '700' },
  plus: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -26,
    marginBottom: 4,
    shadowColor: colors.accent,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
});
