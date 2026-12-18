import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { SIDE_ITEMS } from '../lib/navigation';
import { useUnreadCount } from '../lib/useUnreadCount';
import { colors } from '../theme';
import { Icon } from './Icon';
import LanguageSwitcher from './LanguageSwitcher';
import { CountBadge } from './NotificationBell';

/** Side menu on wide screens (computer): every section always in view. */
export default function Sidebar({ onPlus }: { onPlus: () => void }) {
  const { t } = useTranslation();
  const { logout } = useAuth();
  const path = usePathname();
  const unread = useUnreadCount();

  return (
    <View style={styles.side} accessibilityRole="navigation">
      <Text style={styles.logo}>{t('app.name')}</Text>

      <Pressable style={styles.plus} onPress={onPlus} accessibilityRole="button" accessibilityLabel={t('quick.open')}>
        <Icon name="add" size={20} color="#FFFFFF" />
        <Text style={styles.plusText}>{t('quick.new')}</Text>
      </Pressable>

      {SIDE_ITEMS.map((item) => {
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
            {item.key === 'notifications' && <CountBadge count={unread} />}
          </Pressable>
        );
      })}

      <View style={styles.grow} />
      <LanguageSwitcher />
      <Pressable style={styles.item} onPress={logout} accessibilityRole="button">
        <Icon name="log-out-outline" size={20} color={colors.text2} />
        <Text style={styles.itemText}>{t('auth.logout')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  side: {
    width: 240,
    backgroundColor: colors.card,
    borderEndWidth: 1,
    borderEndColor: colors.line,
    paddingHorizontal: 12,
    paddingVertical: 18,
    gap: 4,
  },
  logo: { fontSize: 24, fontWeight: '800', color: colors.accent, paddingHorizontal: 10, marginBottom: 12, textAlign: 'auto' },
  plus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.accent,
    borderRadius: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  plusText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12 },
  itemActive: { backgroundColor: colors.accentSoft },
  itemText: { flex: 1, fontSize: 15, color: colors.text, textAlign: 'auto' },
  itemTextActive: { color: colors.accent, fontWeight: '700' },
  grow: { flex: 1, minHeight: 16 },
});
