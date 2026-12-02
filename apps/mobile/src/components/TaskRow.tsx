import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { CATEGORY_ICONS } from '../lib/appliances';
import { completeTask, taskIcon, taskTitle, type Task } from '../lib/tasks';
import DueBadge from './DueBadge';

/** One maintenance task: tap to open it, or tap ✓ to mark it done today. */
export default function TaskRow({ task, onChanged }: { task: Task; onChanged: (task: Task) => void }) {
  const { t } = useTranslation();
  const { token } = useAuth();
  const [busy, setBusy] = useState(false);

  async function markDone() {
    setBusy(true);
    try {
      onChanged(await completeTask(token!, task.id));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.card}>
      <Pressable
        style={styles.main}
        onPress={() => router.push({ pathname: '/maintenance/[id]', params: { id: task.id } })}
        accessibilityRole="button"
      >
        <Text style={styles.icon}>{taskIcon(task)}</Text>
        <View style={styles.info}>
          <Text style={styles.title}>{taskTitle(task, t)}</Text>
          <Text style={styles.sub}>
            {task.appliance
              ? `${CATEGORY_ICONS[task.appliance.category]} ${task.appliance.name}`
              : `🏠 ${t('maintenance.wholeHome')}`}
            {' · '}
            {t('maintenance.every', { days: task.intervalDays })}
          </Text>
          <DueBadge nextDueAt={task.nextDueAt} />
        </View>
      </Pressable>
      <Pressable
        style={styles.done}
        onPress={markDone}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={t('maintenance.markDone')}
      >
        {busy ? <ActivityIndicator color="#166534" /> : <Text style={styles.doneText}>✓</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  main: { flex: 1, flexDirection: 'row', gap: 12 },
  icon: { fontSize: 26 },
  info: { flex: 1, gap: 4 },
  title: { fontSize: 15, fontWeight: '600', color: '#0F172A', textAlign: 'auto' },
  sub: { fontSize: 13, color: '#64748B', textAlign: 'auto' },
  done: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#22C55E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneText: { fontSize: 20, color: '#166534', fontWeight: '700' },
});
