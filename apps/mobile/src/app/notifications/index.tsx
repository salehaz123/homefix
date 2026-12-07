import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../auth/AuthContext';
import Screen from '../../components/Screen';
import ScreenHeader from '../../components/ScreenHeader';
import {
  dayLabel,
  describeNotification,
  dismissNotification,
  listNotifications,
  markAllRead,
  markRead,
  type AppNotification,
} from '../../lib/notifications';
import { todayYmd } from '../../lib/schedule';

/** All notifications: warranty ending, maintenance due, night check. */
export default function NotificationsPage() {
  const { t } = useTranslation();
  const { token } = useAuth();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    listNotifications(token!)
      .then((r) => {
        setItems(r.notifications);
        setError(false);
      })
      .catch(() => setError(true));
  }, [token]);

  useFocusEffect(load);

  function open(n: AppNotification) {
    const { href } = describeNotification(n, t);
    if (!n.readAt) markRead(token!, n.id).catch(() => {});
    router.push(href);
  }

  async function dismiss(n: AppNotification) {
    setItems((list) => list?.filter((x) => x.id !== n.id) ?? null);
    await dismissNotification(token!, n.id).catch(load);
  }

  async function readAll() {
    const now = new Date().toISOString();
    setItems((list) => list?.map((x) => ({ ...x, readAt: x.readAt ?? now })) ?? null);
    await markAllRead(token!).catch(load);
  }

  const unread = (items ?? []).filter((n) => !n.readAt).length;
  const settingsButton = (
    <Pressable
      onPress={() => router.push('/notifications/settings')}
      style={styles.iconButton}
      accessibilityRole="button"
      accessibilityLabel={t('notifications.settings')}
    >
      <Text style={styles.iconButtonText}>⚙️</Text>
    </Pressable>
  );

  return (
    <Screen>
      <ScreenHeader title={t('notifications.title')} right={settingsButton} />

      {error && <Text style={styles.error}>{t('notifications.loadError')}</Text>}
      {!items && !error && <ActivityIndicator size="large" color="#1E40AF" style={styles.loader} />}

      {items && items.length === 0 && (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>🎉</Text>
          <Text style={styles.emptyTitle}>{t('notifications.emptyTitle')}</Text>
          <Text style={styles.emptyText}>{t('notifications.emptyText')}</Text>
        </View>
      )}

      {unread > 0 && (
        <Pressable onPress={readAll} style={styles.readAll} accessibilityRole="button">
          <Text style={styles.readAllText}>✓ {t('notifications.markAllRead')}</Text>
        </Pressable>
      )}

      <View style={styles.list}>
        {(items ?? []).map((n) => {
          const { icon, title, body } = describeNotification(n, t);
          const isNew = !n.readAt;
          return (
            <View key={n.id} style={[styles.card, isNew && styles.cardNew]}>
              <Pressable style={styles.main} onPress={() => open(n)} accessibilityRole="button">
                <Text style={styles.icon}>{icon}</Text>
                <View style={styles.texts}>
                  <View style={styles.titleRow}>
                    {isNew && <View style={styles.dot} accessibilityLabel={t('notifications.new')} />}
                    <Text style={[styles.title, isNew && styles.titleNew]}>{title}</Text>
                  </View>
                  <Text style={styles.body}>{body}</Text>
                  <Text style={styles.when}>{dayLabel(todayYmd(new Date(n.createdAt)), t)}</Text>
                </View>
              </Pressable>
              <Pressable
                onPress={() => dismiss(n)}
                style={styles.close}
                accessibilityRole="button"
                accessibilityLabel={t('notifications.dismiss')}
              >
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: 32 },
  error: { color: '#B91C1C', textAlign: 'center', marginVertical: 12 },
  iconButton: { padding: 6 },
  iconButtonText: { fontSize: 20 },
  empty: { alignItems: 'center', paddingVertical: 40, gap: 8 },
  emptyIcon: { fontSize: 44 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A' },
  emptyText: { fontSize: 14, color: '#64748B', textAlign: 'center' },
  readAll: { alignSelf: 'flex-end', paddingVertical: 6, marginBottom: 8 },
  readAllText: { color: '#1E40AF', fontWeight: '600', fontSize: 14 },
  list: { gap: 10 },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardNew: { borderColor: '#93C5FD', backgroundColor: '#F0F7FF' },
  main: { flex: 1, flexDirection: 'row', gap: 12, padding: 14 },
  icon: { fontSize: 26 },
  texts: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#2563EB' },
  title: { fontSize: 15, color: '#0F172A', fontWeight: '600', textAlign: 'auto' },
  titleNew: { fontWeight: '700' },
  body: { fontSize: 14, color: '#334155', textAlign: 'auto' },
  when: { fontSize: 12, color: '#64748B', textAlign: 'auto' },
  close: { padding: 12 },
  closeText: { fontSize: 16, color: '#94A3B8' },
});
