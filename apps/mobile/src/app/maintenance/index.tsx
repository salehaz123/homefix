import { useCallback, useState } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../auth/AuthContext';
import { Icon, type IconName } from '../../components/Icon';
import Screen from '../../components/Screen';
import ScreenHeader from '../../components/ScreenHeader';
import TaskRow from '../../components/TaskRow';
import { EmptyState, Grid, HeaderButton, LoadError, SkeletonList } from '../../components/ui';
import { dueStatus } from '../../lib/schedule';
import { byDue, listTasks, type Task } from '../../lib/tasks';
import { makeStyles, useColors, type Palette } from '../../theme';
import { useHome } from '../../components/HomeProvider';

const GROUPS = ['overdue', 'thisWeek', 'later'] as const;
type Group = (typeof GROUPS)[number];

const GROUP_LOOK: Record<Group, { icon: IconName; color: (c: Palette) => string; bg: (c: Palette) => string }> = {
  overdue: { icon: 'alert-circle', color: (c) => c.danger, bg: (c) => c.dangerSoft },
  thisWeek: { icon: 'time', color: (c) => c.warn, bg: (c) => c.warnSoft },
  later: { icon: 'calendar', color: (c) => c.accent, bg: (c) => c.accentSoft },
};

const groupOf = (task: Task): Group => {
  const { status } = dueStatus(task.nextDueAt);
  return status === 'overdue' ? 'overdue' : status === 'later' ? 'later' : 'thisWeek';
};

/** Maintenance calendar: what is overdue, what is due this week, and what comes later. */
export default function MaintenancePage() {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const { canEdit } = useHome();
  const { token } = useAuth();
  const { width } = useWindowDimensions();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    setError(false);
    listTasks(token!)
      .then(setTasks)
      .catch(() => setError(true));
  }, [token]);

  useFocusEffect(load);

  const replace = (updated: Task) =>
    setTasks((list) =>
      (list ?? []).map((x) => (x.id === updated.id ? updated : x)).sort(byDue),
    );

  const add = () => router.push('/maintenance/new');
  const twoColumns = width >= 1000;

  return (
    <Screen wide={twoColumns}>
      <ScreenHeader
        title={t('maintenance.sectionTitle')}
        right={canEdit ? <HeaderButton label={t('appliances.add')} icon="add" onPress={add} /> : undefined}
        root
      />

      {error ? (
        <LoadError onRetry={load} />
      ) : !tasks ? (
        <SkeletonList />
      ) : tasks.length === 0 ? (
        <EmptyState icon="calendar-outline" title={t('maintenance.emptyTitle')} text={t('maintenance.empty')} action={canEdit ? t('maintenance.addTask') : undefined} onAction={canEdit ? add : undefined} />
      ) : (
        <View style={styles.list}>
          <View style={styles.stats}>
            {GROUPS.map((group) => {
              const look = GROUP_LOOK[group];
              const count = tasks.filter((task) => groupOf(task) === group).length;
              return (
                <View key={group} style={[styles.stat, { backgroundColor: look.bg(colors) }]}>
                  <Icon name={look.icon} size={18} color={look.color(colors)} />
                  <Text style={[styles.statNum, { color: look.color(colors) }]}>{count}</Text>
                  <Text style={styles.statLabel} numberOfLines={1}>
                    {t(`maintenance.groups.${group}`)}
                  </Text>
                </View>
              );
            })}
          </View>

          {GROUPS.map((group) => {
            const items = tasks.filter((task) => groupOf(task) === group);
            if (items.length === 0) return null;
            const look = GROUP_LOOK[group];
            return (
              <View key={group} style={styles.group}>
                <View style={styles.groupHead}>
                  <View style={[styles.groupBar, { backgroundColor: look.color(colors) }]} />
                  <Text style={styles.groupTitle}>{t(`maintenance.groups.${group}`)}</Text>
                  <Text style={styles.groupCount}>{items.length}</Text>
                </View>
                <Grid columns={twoColumns ? 2 : 1}>
                  {items.map((task) => (
                    <TaskRow key={task.id} task={task} onChanged={replace} />
                  ))}
                </Grid>
              </View>
            );
          })}
          <View style={styles.hintRow}>
            <Icon name="checkmark-circle-outline" size={15} color={colors.text3} />
            <Text style={styles.hint}>{t('maintenance.doneHint')}</Text>
          </View>
        </View>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((c) => ({
  list: { gap: 20 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 8, alignItems: 'center', gap: 2 },
  statNum: { fontSize: 22, fontWeight: '800' },
  statLabel: { fontSize: 12, color: c.textMid, fontWeight: '600' },
  group: { gap: 10 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  groupBar: { width: 4, height: 18, borderRadius: 2 },
  groupTitle: { fontSize: 16, fontWeight: '800', color: c.text, textAlign: 'auto' },
  groupCount: {
    fontSize: 12,
    fontWeight: '700',
    color: c.text2,
    backgroundColor: c.chip,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  hintRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  hint: { fontSize: 12, color: c.text3, textAlign: 'center' },
}));
