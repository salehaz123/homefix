import { Pressable, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { useNewReports } from '../lib/adminTools';
import { ADMIN_ITEMS, TAB_ITEMS, type NavItem } from '../lib/navigation';
import { makeStyles, useColors } from '../theme';
import { Icon } from './Icon';
import { useHome } from './HomeProvider';

/** Phone bottom bar: Home, Appliances, (+), Maintenance, Repairs. Admins get Dashboard, Users, Reports, Log. */
export default function TabBar({ onPlus }: { onPlus: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const { token, isAdmin } = useAuth();
  const { canEdit } = useHome();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const newReports = useNewReports(token, isAdmin, path);
  const [a, b, c, d] = TAB_ITEMS;

  const tab = (item: NavItem, badge = 0) => {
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
        <View>
          <Icon name={active ? item.iconActive : item.icon} size={23} color={active ? colors.accent : colors.text2} />
          {badge > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{badge > 9 ? '9+' : badge}</Text>
            </View>
          )}
        </View>
        <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
          {t(`tabs.${item.key}`)}
        </Text>
      </Pressable>
    );
  };

  if (isAdmin) {
    return (
      <View style={[styles.bar, styles.adminBar, { paddingBottom: Math.max(insets.bottom, 8) }]} accessibilityRole="tablist">
        {ADMIN_ITEMS.map((item) => tab(item, item.key === 'adminFeedback' ? newReports : 0))}
      </View>
    );
  }

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]} accessibilityRole="tablist">
      {tab(a)}
      {tab(b)}
      {/* Viewers can only look, so they have no + button. */}
      {canEdit && (
        <View style={styles.tab}>
          <Pressable onPress={onPlus} style={styles.plus} accessibilityRole="button" accessibilityLabel={t('quick.open')}>
            <Icon name="add" size={30} color={colors.onPrimary} />
          </Pressable>
        </View>
      )}
      {tab(c)}
      {tab(d)}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: c.card,
    borderTopWidth: 1,
    borderTopColor: c.line,
    paddingTop: 6,
  },
  adminBar: { alignItems: 'center', paddingTop: 8 },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
  badge: {
    position: 'absolute',
    top: -4,
    end: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: c.dangerSolid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  label: { fontSize: 11, color: c.text2 },
  labelActive: { color: c.accent, fontWeight: '700' },
  plus: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -26,
    marginBottom: 4,
    shadowColor: c.accent,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
}));
