import { Pressable, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { useNewReports } from '../lib/adminTools';
import { ADMIN_ITEMS, SIDE_ITEMS, type NavItem } from '../lib/navigation';
import { useUnreadCount } from '../lib/useUnreadCount';
import { makeStyles, useColors } from '../theme';
import { Avatar } from './AdminUI';
import { Icon } from './Icon';
import LanguageSwitcher from './LanguageSwitcher';
import { CountBadge } from './NotificationBell';
import ThemeToggle from './ThemeToggle';
import { useHome } from './HomeProvider';

/**
 * Side menu on wide screens (computer): every section always in view.
 * Admins get their own menu (dashboard, users, reports, log): they manage the app, they have no home in it.
 */
export default function Sidebar({ onPlus }: { onPlus: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const { user, token, logout, isAdmin } = useAuth();
  const { canEdit } = useHome();
  const path = usePathname();
  const unread = useUnreadCount(!isAdmin);
  const newReports = useNewReports(token, isAdmin, path);

  const link = (item: NavItem, badge = 0) => {
    const active = item.match(path);
    return (
      <Pressable
        key={item.key}
        style={[styles.item, active && styles.itemActive]}
        onPress={() => router.navigate(item.href)}
        accessibilityRole="link"
        accessibilityState={{ selected: active }}
      >
        <Icon name={active ? item.iconActive : item.icon} size={20} color={active ? colors.accent : colors.text2} />
        <Text style={[styles.itemText, active && styles.itemTextActive]}>{t(`tabs.${item.key}`)}</Text>
        <CountBadge count={badge} />
      </Pressable>
    );
  };

  return (
    <View style={styles.side} accessibilityRole="navigation">
      <Text style={styles.logo}>{t('app.name')}</Text>

      {isAdmin ? (
        <View style={styles.console}>
          <Icon name="shield-checkmark" size={16} color={colors.onPrimary} />
          <Text style={styles.consoleText}>{t('admin.console')}</Text>
        </View>
      ) : canEdit ? (
        <Pressable style={styles.plus} onPress={onPlus} accessibilityRole="button" accessibilityLabel={t('quick.open')}>
          <Icon name="add" size={20} color={colors.onPrimary} />
          <Text style={styles.plusText}>{t('quick.new')}</Text>
        </Pressable>
      ) : null}

      {isAdmin
        ? ADMIN_ITEMS.map((item) => link(item, item.key === 'adminFeedback' ? newReports : 0))
        : SIDE_ITEMS.map((item) => link(item, item.key === 'notifications' ? unread : 0))}

      <View style={styles.grow} />

      {!isAdmin && (
        <Pressable
          style={styles.item}
          onPress={() => router.push({ pathname: '/feedback', params: { from: path } })}
          accessibilityRole="button"
        >
          <Icon name="bug-outline" size={20} color={colors.text2} />
          <Text style={styles.itemText}>{t('feedback.menu')}</Text>
        </Pressable>
      )}
      <LanguageSwitcher />
      <ThemeToggle wide />

      {isAdmin && user && (
        <View style={styles.me}>
          <Avatar name={user.name} size={36} admin />
          <View style={styles.meText}>
            <Text style={styles.meName} numberOfLines={1}>
              {user.name}
            </Text>
            <Text style={styles.meRole}>{t('admin.admin')}</Text>
          </View>
        </View>
      )}
      <Pressable style={styles.item} onPress={logout} accessibilityRole="button">
        <Icon name="log-out-outline" size={20} color={colors.text2} />
        <Text style={styles.itemText}>{t('auth.logout')}</Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  side: {
    width: 240,
    backgroundColor: c.card,
    borderEndWidth: 1,
    borderEndColor: c.line,
    paddingHorizontal: 12,
    paddingVertical: 18,
    gap: 4,
  },
  logo: { fontSize: 24, fontWeight: '800', color: c.accent, paddingHorizontal: 10, marginBottom: 12, textAlign: 'auto' },
  plus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: c.primary,
    borderRadius: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  plusText: { color: c.onPrimary, fontWeight: '700', fontSize: 15 },
  console: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: c.primary,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  consoleText: { color: c.onPrimary, fontWeight: '800', fontSize: 14 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12 },
  itemActive: { backgroundColor: c.accentSoft },
  itemText: { flex: 1, fontSize: 15, color: c.text, textAlign: 'auto' },
  itemTextActive: { color: c.accent, fontWeight: '700' },
  grow: { flex: 1, minHeight: 16 },
  me: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    backgroundColor: c.card2,
    borderWidth: 1,
    borderColor: c.line,
    marginTop: 6,
  },
  meText: { flex: 1 },
  meName: { fontSize: 14, fontWeight: '700', color: c.text, textAlign: 'auto' },
  meRole: { fontSize: 12, color: c.accent, fontWeight: '600', textAlign: 'auto' },
}));
