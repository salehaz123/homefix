import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { unreadCount } from '../lib/notifications';

const REFRESH_MS = 60_000;

/** 🔔 in the top bar, with the number of unread notifications. */
export default function NotificationBell() {
  const { t } = useTranslation();
  const { token } = useAuth();
  const pathname = usePathname();
  const [count, setCount] = useState(0);

  // Refresh when moving between pages, and every minute.
  useEffect(() => {
    if (!token) return;
    let alive = true;
    const load = () =>
      unreadCount(token)
        .then((n) => alive && setCount(n))
        .catch(() => {});
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [token, pathname]);

  if (!token) return null;

  const label = count > 0 ? t('notifications.bellUnread', { count }) : t('notifications.title');
  return (
    <Pressable
      onPress={() => router.push('/notifications')}
      style={styles.bell}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Text style={styles.icon}>🔔</Text>
      {count > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count > 9 ? '9+' : count}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bell: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  icon: { fontSize: 20 },
  badge: {
    position: 'absolute',
    top: 0,
    end: 0,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
});
