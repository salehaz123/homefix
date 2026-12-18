import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../auth/AuthContext';
import { Icon, type IconName } from '../../components/Icon';
import Screen from '../../components/Screen';
import ScreenHeader from '../../components/ScreenHeader';
import { EmptyState, IconButton, LoadError, SkeletonList } from '../../components/ui';
import {
  dayLabel,
  describeNotification,
  dismissNotification,
  listNotifications,
  markAllRead,
  markRead,
  type AppNotification,
  type NotificationKind,
} from '../../lib/notifications';
import { todayYmd } from '../../lib/schedule';
import { makeStyles, useColors, type Palette } from '../../theme';

const LOOK: Record<NotificationKind, { icon: IconName; fg: (c: Palette) => string; bg: (c: Palette) => string }> = {
  WARRANTY_30: { icon: 'shield-half-outline', fg: (c) => c.warn, bg: (c) => c.warnSoft },
  WARRANTY_7: { icon: 'shield-half-outline', fg: (c) => c.warn, bg: (c) => c.warnSoft },
  WARRANTY_TODAY: { icon: 'shield-outline', fg: (c) => c.danger, bg: (c) => c.dangerSoft },
  TASK_DUE: { icon: 'calendar-outline', fg: (c) => c.accent, bg: (c) => c.accentSoft },
  TASK_OVERDUE: { icon: 'alert-circle-outline', fg: (c) => c.danger, bg: (c) => c.dangerSoft },
  NIGHT_CHECK: { icon: 'moon-outline', fg: (c) => c.violet, bg: (c) => c.infoSoft },
};

/** All notifications: warranty ending, maintenance due, night check. */
export default function NotificationsPage() {
  const styles = useStyles();
  const colors = useColors();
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

  return (
    <Screen>
      <ScreenHeader
        title={t('notifications.title')}
        right={<IconButton icon="settings-outline" label={t('notifications.settings')} onPress={() => router.push('/notifications/settings')} />}
      />

      {error && <LoadError onRetry={load} />}
      {!items && !error && <SkeletonList count={3} />}

      {items && items.length === 0 && (
        <EmptyState icon="notifications-off-outline" title={t('notifications.emptyTitle')} text={t('notifications.emptyText')} />
      )}

      {unread > 0 && (
        <View style={styles.bar}>
          <Text style={styles.barText}>{t('notifications.unreadCount', { count: unread })}</Text>
          <Pressable onPress={readAll} style={styles.readAll} accessibilityRole="button" hitSlop={6}>
            <Icon name="checkmark-done" size={17} color={colors.accent} />
            <Text style={styles.readAllText}>{t('notifications.markAllRead')}</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.list}>
        {(items ?? []).map((n) => {
          const { title, body } = describeNotification(n, t);
          const look = LOOK[n.kind];
          const isNew = !n.readAt;
          return (
            <View key={n.id} style={[styles.card, isNew && styles.cardNew]}>
              <Pressable style={styles.main} onPress={() => open(n)} accessibilityRole="button">
                <View style={[styles.iconBox, { backgroundColor: look.bg(colors) }]}>
                  <Icon name={look.icon} size={22} color={look.fg(colors)} />
                </View>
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
                hitSlop={6}
              >
                <Icon name="close" size={18} color={colors.text3} />
              </Pressable>
            </View>
          );
        })}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((c) => ({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, gap: 8 },
  barText: { fontSize: 14, color: c.text2, fontWeight: '600', textAlign: 'auto' },
  readAll: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6 },
  readAllText: { color: c.accent, fontWeight: '700', fontSize: 14 },
  list: { gap: 10 },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: c.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: c.line,
  },
  cardNew: { borderColor: c.accentLine, backgroundColor: c.accentSoft },
  main: { flex: 1, flexDirection: 'row', gap: 12, padding: 14 },
  iconBox: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.primary },
  title: { flexShrink: 1, fontSize: 15, color: c.text, fontWeight: '600', textAlign: 'auto' },
  titleNew: { fontWeight: '800' },
  body: { fontSize: 14, color: c.textMid, textAlign: 'auto' },
  when: { fontSize: 12, color: c.text2, textAlign: 'auto' },
  close: { padding: 12 },
}));
