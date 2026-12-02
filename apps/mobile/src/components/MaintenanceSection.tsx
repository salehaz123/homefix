import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import type { Appliance } from '../lib/appliances';
import { createTask, listTasks, type Task } from '../lib/tasks';
import { firstDueDate, templatesFor } from '../lib/templates';
import TaskRow from './TaskRow';

/** On an appliance page: its maintenance tasks, with one tap to add all the recommended ones. */
export default function MaintenanceSection({ appliance }: { appliance: Appliance }) {
  const { t } = useTranslation();
  const { token } = useAuth();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [adding, setAdding] = useState(false);

  useFocusEffect(
    useCallback(() => {
      listTasks(token!, appliance.id)
        .then(setTasks)
        .catch(() => setTasks([]));
    }, [token, appliance.id]),
  );

  // Recommended tasks this appliance doesn't have yet.
  const missing = templatesFor(appliance.category).filter((tpl) => !tasks?.some((task) => task.templateKey === tpl.key));

  async function addRecommended() {
    setAdding(true);
    try {
      const created = await Promise.all(
        missing.map((tpl) =>
          createTask(token!, {
            title: t(`templates.${tpl.key}.title`),
            description: null,
            templateKey: tpl.key,
            applianceId: appliance.id,
            intervalDays: tpl.intervalDays,
            nextDueAt: firstDueDate(tpl),
          }),
        ),
      );
      setTasks((list) => [...(list ?? []), ...created].sort((a, b) => a.nextDueAt.localeCompare(b.nextDueAt)));
    } finally {
      setAdding(false);
    }
  }

  const replace = (updated: Task) =>
    setTasks((list) =>
      (list ?? []).map((x) => (x.id === updated.id ? updated : x)).sort((a, b) => a.nextDueAt.localeCompare(b.nextDueAt)),
    );

  return (
    <View style={styles.card}>
      <Text style={styles.title}>🗓️ {t('maintenance.sectionTitle')}</Text>

      {!tasks ? (
        <ActivityIndicator color="#1E40AF" />
      ) : tasks.length === 0 ? (
        <Text style={styles.muted}>{t('maintenance.noTasksForAppliance')}</Text>
      ) : (
        tasks.map((task) => <TaskRow key={task.id} task={task} onChanged={replace} />)
      )}

      {tasks && missing.length > 0 && (
        <Pressable style={styles.recommend} onPress={addRecommended} disabled={adding} accessibilityRole="button">
          {adding ? (
            <ActivityIndicator color="#1E40AF" />
          ) : (
            <Text style={styles.recommendText}>⭐ {t('maintenance.addRecommended', { n: missing.length })}</Text>
          )}
        </Pressable>
      )}

      <Pressable
        style={styles.add}
        onPress={() => router.push({ pathname: '/maintenance/new', params: { applianceId: appliance.id } })}
        accessibilityRole="button"
      >
        <Text style={styles.addText}>+ {t('maintenance.addTask')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, gap: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  title: { fontSize: 17, fontWeight: '700', color: '#0F172A', textAlign: 'auto' },
  muted: { fontSize: 13, color: '#64748B', textAlign: 'auto' },
  recommend: { backgroundColor: '#EFF6FF', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  recommendText: { color: '#1E40AF', fontWeight: '600', fontSize: 15 },
  add: { borderWidth: 1, borderColor: '#1E40AF', borderStyle: 'dashed', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  addText: { color: '#1E40AF', fontWeight: '600', fontSize: 15 },
});
