import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../../auth/AuthContext';
import DateField from '../../../components/DateField';
import DueBadge from '../../../components/DueBadge';
import Screen from '../../../components/Screen';
import ScreenHeader from '../../../components/ScreenHeader';
import { CATEGORY_ICONS } from '../../../lib/appliances';
import { todayYmd } from '../../../lib/schedule';
import { completeTask, deleteTask, getTask, taskIcon, taskTitle, type Task, type TaskLog } from '../../../lib/tasks';
import { findTemplate } from '../../../lib/templates';
import { isRealDate } from '../../../lib/warranty';

const ltr = (s: string) => `⁦${s}⁩`;

/** One maintenance task: tip, mark as done (with date and notes), history, edit, delete. */
export default function TaskPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { token } = useAuth();

  const [task, setTask] = useState<(Task & { logs: TaskLog[] }) | null>(null);
  const [error, setError] = useState(false);
  const [doneOn, setDoneOn] = useState(todayYmd());
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(() => {
    getTask(token!, id)
      .then(setTask)
      .catch(() => setError(true));
  }, [token, id]);

  useFocusEffect(load);

  async function markDone() {
    if (!isRealDate(doneOn)) return;
    setBusy(true);
    try {
      await completeTask(token!, id, doneOn, notes.trim() || undefined);
      setNotes('');
      setSaved(true);
      load();
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirmDelete) {
      setConfirmDelete(true); // first tap asks, second tap deletes
      return;
    }
    await deleteTask(token!, id);
    router.dismissTo('/maintenance');
  }

  if (error) {
    return (
      <Screen>
        <ScreenHeader title={t('maintenance.sectionTitle')} parent="/maintenance" />
        <Text style={styles.error}>{t('maintenance.notFound')}</Text>
      </Screen>
    );
  }
  if (!task) {
    return (
      <Screen>
        <ActivityIndicator size="large" color="#1E40AF" style={styles.loader} />
      </Screen>
    );
  }

  const template = findTemplate(task.templateKey);
  const editButton = (
    <Pressable
      style={styles.editButton}
      onPress={() => router.push({ pathname: '/maintenance/[id]/edit', params: { id } })}
      accessibilityRole="button"
    >
      <Text style={styles.editText}>✏️ {t('common.edit')}</Text>
    </Pressable>
  );

  return (
    <Screen>
      <ScreenHeader title={t('maintenance.sectionTitle')} right={editButton} parent="/maintenance" />

      <View style={styles.gap}>
        <View style={styles.card}>
          <View style={styles.top}>
            <Text style={styles.bigIcon}>{taskIcon(task)}</Text>
            <DueBadge nextDueAt={task.nextDueAt} />
          </View>
          <Text style={styles.title}>{taskTitle(task, t)}</Text>
          {template && <Text style={styles.tip}>{t(`templates.${template.key}.tip`)}</Text>}
          {task.description ? <Text style={styles.tip}>{task.description}</Text> : null}

          {task.appliance ? (
            <Pressable
              onPress={() => router.push({ pathname: '/appliances/[id]', params: { id: task.appliance!.id } })}
              accessibilityRole="link"
            >
              <Text style={styles.link}>
                {CATEGORY_ICONS[task.appliance.category]} {task.appliance.name}
              </Text>
            </Pressable>
          ) : (
            <Text style={styles.muted}>🏠 {t('maintenance.wholeHome')}</Text>
          )}

          <Row label={t('maintenance.fields.interval')} value={t('maintenance.every', { days: task.intervalDays })} />
          <Row label={t('maintenance.fields.nextDue')} value={ltr(task.nextDueAt.slice(0, 10))} />
          <Row
            label={t('maintenance.lastDone')}
            value={task.lastDoneAt ? ltr(task.lastDoneAt.slice(0, 10)) : t('maintenance.never')}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.section}>✅ {t('maintenance.markDone')}</Text>
          <DateField label={t('maintenance.doneOn')} value={doneOn} onChange={setDoneOn} />
          <TextInput
            style={styles.input}
            value={notes}
            onChangeText={setNotes}
            placeholder={t('maintenance.notesPlaceholder')}
            placeholderTextColor="#94A3B8"
            accessibilityLabel={t('maintenance.notesPlaceholder')}
          />
          {saved && <Text style={styles.saved}>{t('maintenance.savedDone')}</Text>}
          <Pressable style={[styles.doneButton, busy && styles.busy]} onPress={markDone} disabled={busy} accessibilityRole="button">
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.doneText}>✓ {t('maintenance.markDone')}</Text>}
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.section}>📜 {t('maintenance.history')}</Text>
          {task.logs.length === 0 ? (
            <Text style={styles.muted}>{t('maintenance.noHistory')}</Text>
          ) : (
            task.logs.map((log) => (
              <View key={log.id} style={styles.log}>
                <Text style={styles.logDate}>
                  ✓ {ltr(log.doneAt.slice(0, 10))}
                  {log.doneBy ? ` · ${log.doneBy.name}` : ''}
                </Text>
                {log.notes ? <Text style={styles.muted}>{log.notes}</Text> : null}
              </View>
            ))
          )}
        </View>

        <Pressable style={styles.deleteButton} onPress={remove} accessibilityRole="button">
          <Text style={styles.deleteText}>{confirmDelete ? t('appliances.confirmDelete') : t('common.delete')}</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: 32 },
  error: { color: '#B91C1C', textAlign: 'center', marginTop: 24 },
  gap: { gap: 16 },
  editButton: { borderWidth: 1, borderColor: '#1E40AF', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  editText: { color: '#1E40AF', fontWeight: '600', fontSize: 14 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, gap: 10, borderWidth: 1, borderColor: '#E2E8F0' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bigIcon: { fontSize: 36 },
  title: { fontSize: 20, fontWeight: '700', color: '#0F172A', textAlign: 'auto' },
  tip: { fontSize: 14, color: '#334155', textAlign: 'auto' },
  link: { fontSize: 15, color: '#1E40AF', fontWeight: '600', textAlign: 'auto' },
  muted: { fontSize: 14, color: '#64748B', textAlign: 'auto' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 8 },
  rowLabel: { fontSize: 14, color: '#64748B' },
  rowValue: { fontSize: 14, color: '#0F172A', fontWeight: '600' },
  section: { fontSize: 17, fontWeight: '700', color: '#0F172A', textAlign: 'auto' },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: '#F8FAFC',
    textAlign: 'auto',
  },
  saved: { color: '#166534', fontSize: 14, fontWeight: '600', textAlign: 'auto' },
  doneButton: { backgroundColor: '#16A34A', borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
  busy: { opacity: 0.7 },
  doneText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  log: { borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 8, gap: 2 },
  logDate: { fontSize: 14, color: '#0F172A', fontWeight: '600', textAlign: 'auto' },
  deleteButton: { paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: '#FCA5A5', alignItems: 'center' },
  deleteText: { color: '#B91C1C', fontSize: 15, fontWeight: '600' },
});
