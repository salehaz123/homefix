import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../auth/AuthContext';
import Screen from '../../components/Screen';
import ScreenHeader from '../../components/ScreenHeader';
import TaskRow from '../../components/TaskRow';
import { dueStatus } from '../../lib/schedule';
import { listTasks, type Task } from '../../lib/tasks';

const GROUPS = ['overdue', 'thisWeek', 'later'] as const;

/** Maintenance calendar: what is overdue, what is due this week, and what comes later. */
export default function MaintenancePage() {
  const { t } = useTranslation();
  const { token } = useAuth();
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
      (list ?? []).map((x) => (x.id === updated.id ? updated : x)).sort((a, b) => a.nextDueAt.localeCompare(b.nextDueAt)),
    );

  const groupOf = (task: Task) => {
    const { status } = dueStatus(task.nextDueAt);
    return status === 'overdue' ? 'overdue' : status === 'later' ? 'later' : 'thisWeek';
  };

  const addButton = (
    <Pressable style={styles.addButton} onPress={() => router.push('/maintenance/new')} accessibilityRole="button">
      <Text style={styles.addText}>+ {t('appliances.add')}</Text>
    </Pressable>
  );

  return (
    <Screen>
      <ScreenHeader title={t('maintenance.sectionTitle')} right={addButton} root />

      {error ? (
        <Pressable onPress={load} accessibilityRole="button">
          <Text style={styles.error}>{t('appliances.loadError')}</Text>
        </Pressable>
      ) : !tasks ? (
        <ActivityIndicator size="large" color="#1E40AF" style={styles.loader} />
      ) : tasks.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>🗓️</Text>
          <Text style={styles.emptyText}>{t('maintenance.empty')}</Text>
        </View>
      ) : (
        <View style={styles.list}>
          {GROUPS.map((group) => {
            const items = tasks.filter((task) => groupOf(task) === group);
            if (items.length === 0) return null;
            return (
              <View key={group} style={styles.group}>
                <Text style={[styles.groupTitle, group === 'overdue' && styles.groupOverdue]}>
                  {t(`maintenance.groups.${group}`)} ({items.length})
                </Text>
                {items.map((task) => (
                  <TaskRow key={task.id} task={task} onChanged={replace} />
                ))}
              </View>
            );
          })}
          <Text style={styles.hint}>{t('maintenance.doneHint')}</Text>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: 32 },
  addButton: { backgroundColor: '#1E40AF', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  addText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
  error: { color: '#B91C1C', textAlign: 'center', marginTop: 24 },
  empty: { alignItems: 'center', marginTop: 32, gap: 8 },
  emptyIcon: { fontSize: 40 },
  emptyText: { color: '#475569', fontSize: 15, textAlign: 'center' },
  list: { gap: 20 },
  group: { gap: 10 },
  groupTitle: { fontSize: 14, fontWeight: '700', color: '#475569', textAlign: 'auto' },
  groupOverdue: { color: '#B91C1C' },
  hint: { fontSize: 12, color: '#94A3B8', textAlign: 'center' },
});
