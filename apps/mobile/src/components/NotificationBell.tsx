import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useUnreadCount } from '../lib/useUnreadCount';
import { makeStyles, useColors } from '../theme';
import { Icon } from './Icon';

/** 🔔 in the top bar, with the number of unread notifications. */
export default function NotificationBell() {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const count = useUnreadCount();
  const label = count > 0 ? t('notifications.bellUnread', { count }) : t('notifications.title');
  return (
    <Pressable
      onPress={() => router.push('/notifications')}
      style={styles.bell}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Icon name="notifications-outline" size={21} color={colors.text} />
      {count > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count > 9 ? '9+' : count}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** The small red number, also used in the side menu. */
export function CountBadge({ count }: { count: number }) {
  const styles = useStyles();
  if (count <= 0) return null;
  return (
    <View style={[styles.badge, styles.inline]}>
      <Text style={styles.badgeText}>{count > 9 ? '9+' : count}</Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  bell: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -5,
    end: -5,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: c.dangerSolid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inline: { position: 'relative', top: 0, end: 0 },
  badgeText: { color: c.onPrimary, fontSize: 11, fontWeight: '700' },
}));
