import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../auth/AuthContext';
import { CategoryIcon, Icon, ThingIcon } from '../../components/Icon';
import Screen from '../../components/Screen';
import ScreenHeader, { Chevron } from '../../components/ScreenHeader';
import { listAppliances, type Appliance } from '../../lib/appliances';
import { formatShekel, listRepairs, type Repair } from '../../lib/repairs';
import { applianceStatus, roomIcon, roomKey, type RoomStatus } from '../../lib/rooms';
import { dueStatus } from '../../lib/schedule';
import { byDue, listTasks, taskEvery, taskTitle, type Task } from '../../lib/tasks';
import { warrantyStatus } from '../../lib/warranty';
import { isRTL } from '../../i18n';
import { makeStyles, textDir, useColors, useStatusColors } from '../../theme';

/** One room: its appliances (with how each is doing), what's coming up there, and what happened there. */
export default function RoomPage() {
  const statusColors = useStatusColors();
  const styles = useStyles();
  const colors = useColors();
  const { room } = useLocalSearchParams<{ room: string }>();
  const key = room === '-' ? '' : roomKey(room ?? '');
  const { t, i18n } = useTranslation();
  const dir = textDir(isRTL(i18n.language));
  const { token } = useAuth();
  const [data, setData] = useState<{ appliances: Appliance[]; tasks: Task[]; repairs: Repair[] } | null>(null);

  useFocusEffect(
    useCallback(() => {
      Promise.all([listAppliances(token!), listTasks(token!), listRepairs(token!)])
        .then(([appliances, tasks, repairs]) => setData({ appliances, tasks, repairs }))
        .catch(() => setData({ appliances: [], tasks: [], repairs: [] }));
    }, [token]),
  );

  if (!data) {
    return (
      <Screen>
        <ScreenHeader title="" parent="/" />
        <ActivityIndicator size="large" color={colors.accent} style={styles.loader} />
      </Screen>
    );
  }

  const appliances = data.appliances.filter((a) => roomKey(a.room) === key);
  const ids = new Set(appliances.map((a) => a.id));
  const name = key ? (appliances[0]?.room ?? room ?? '').trim() : t('dash.noRoom');
  const tasks = data.tasks
    .filter((task) => task.appliance && ids.has(task.appliance.id))
    .sort(byDue)
    .slice(0, 5);
  const repairs = data.repairs.filter((r) => ids.has(r.appliance.id)).slice(0, 5);

  return (
    <Screen>
      <ScreenHeader title={name} parent="/" />
      <View style={styles.gap}>
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <ThingIcon name={roomIcon(key ? name : '')} size={30} color={colors.accent} />
          </View>
          <Text style={styles.heroText}>{t('dash.roomCount', { count: appliances.length })}</Text>
        </View>

        {appliances.map((a) => {
          const status = applianceStatus(a, data.tasks, data.repairs);
          return (
            <Pressable
              key={a.id}
              style={styles.card}
              onPress={() => router.push({ pathname: '/appliances/[id]', params: { id: a.id } })}
              accessibilityRole="link"
            >
              <View style={[styles.icon, { backgroundColor: statusColors[status].bg }]}>
                <CategoryIcon category={a.category} size={24} color={statusColors[status].fg} />
              </View>
              <View style={styles.flex}>
                <Text style={[styles.title, dir]}>{a.name}</Text>
                {(a.brand || a.model) && <Text style={[styles.sub, dir]}>{[a.brand, a.model].filter(Boolean).join(' · ')}</Text>}
                <StatusPill status={status} appliance={a} />
              </View>
              <Chevron />
            </Pressable>
          );
        })}

        {tasks.length > 0 && (
          <>
            <Text style={styles.section}>{t('dash.comingUp')}</Text>
            {tasks.map((task) => {
              const due = dueStatus(task.nextDueAt);
              const tone = due.status === 'overdue' ? 'alert' : due.status === 'later' ? 'ok' : 'warn';
              return (
                <Pressable
                  key={task.id}
                  style={styles.card}
                  onPress={() => router.push({ pathname: '/maintenance/[id]', params: { id: task.id } })}
                  accessibilityRole="link"
                >
                  <View style={[styles.iconSm, { backgroundColor: statusColors[tone].bg }]}>
                    <Icon name="calendar-outline" size={19} color={statusColors[tone].fg} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={[styles.title, dir]}>{taskTitle(task, t)}</Text>
                    <Text style={[styles.sub, dir, { color: statusColors[tone].fg }]}>{task.nextDueAt ? task.nextDueAt.slice(0, 10) : taskEvery(task, t)}</Text>
                  </View>
                </Pressable>
              );
            })}
          </>
        )}

        {repairs.length > 0 && (
          <>
            <Text style={styles.section}>{t('dash.happenedHere')}</Text>
            {repairs.map((r) => (
              <Pressable
                key={r.id}
                style={styles.card}
                onPress={() => router.push({ pathname: '/repairs/[id]', params: { id: r.id } })}
                accessibilityRole="link"
              >
                <View style={[styles.iconSm, { backgroundColor: statusColors[r.status === 'FIXED' ? 'ok' : 'alert'].bg }]}>
                  <Icon
                    name={r.status === 'FIXED' ? 'checkmark' : 'construct-outline'}
                    size={19}
                    color={statusColors[r.status === 'FIXED' ? 'ok' : 'alert'].fg}
                  />
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.title, dir]}>{r.title}</Text>
                  <Text style={[styles.sub, dir]}>
                    {[r.appliance.name, (r.fixedAt ?? r.reportedAt).slice(0, 10), r.cost != null ? formatShekel(Number(r.cost)) : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
              </Pressable>
            ))}
          </>
        )}
      </View>
    </Screen>
  );
}

function StatusPill({ status, appliance }: { status: RoomStatus; appliance: Appliance }) {
  const statusColors = useStatusColors();
  const styles = useStyles();
  const { t } = useTranslation();
  const w = warrantyStatus(appliance.warrantyUntil);
  const label =
    status === 'alert'
      ? t('dash.roomStatus.alert')
      : status === 'warn'
        ? w.status === 'expiring'
          ? t('warranty.expiring', { days: w.daysLeft })
          : t('dash.roomStatus.warn')
        : w.status === 'active'
          ? t('dash.underWarranty')
          : t('dash.roomStatus.ok');
  const c = statusColors[status];
  return (
    <View style={[styles.pill, { backgroundColor: c.bg }]}>
      <Text style={[styles.pillText, { color: c.fg }]}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  loader: { marginTop: 32 },
  gap: { gap: 10 },
  flex: { flex: 1, gap: 2 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  heroIcon: { width: 54, height: 54, borderRadius: 16, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  heroText: { fontSize: 15, color: c.text2 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 16,
    padding: 12,
  },
  icon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  iconSm: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '700', color: c.text, textAlign: 'auto' },
  sub: { fontSize: 13, color: c.text2, textAlign: 'auto' },
  pill: { alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, marginTop: 4 },
  pillText: { fontSize: 12, fontWeight: '700' },
  section: { fontSize: 17, fontWeight: '700', color: c.text, marginTop: 8, textAlign: 'auto' },
}));
