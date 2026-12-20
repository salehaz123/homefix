import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../../auth/AuthContext';
import DateField from '../../../components/DateField';
import DueBadge from '../../../components/DueBadge';
import Screen from '../../../components/Screen';
import ScreenHeader from '../../../components/ScreenHeader';
import { todayYmd } from '../../../lib/schedule';
import { completeTask, countUsage, deleteTask, getTask, taskEvery, taskTitle, type Task, type TaskLog } from '../../../lib/tasks';
import { findTemplate } from '../../../lib/templates';
import { isRealDate } from '../../../lib/warranty';
import { makeStyles, useColors } from '../../../theme';
import { HeaderButton, IconLabel, SkeletonList } from '../../../components/ui';
import { CATEGORY_ICON, taskThing, ThingIcon } from '../../../components/Icon';
import { useToast } from '../../../components/Toast';
import { useHome } from '../../../components/HomeProvider';
import UsageMeter from '../../../components/UsageMeter';

const ltr = (s: string) => `⁦${s}⁩`;

/** One maintenance task: tip, mark as done (with date and notes), history, edit, delete. */
export default function TaskPage() {
  const styles = useStyles();
  const colors = useColors();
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
  const [counter, setCounter] = useState('');
  const toast = useToast();
  const { canEdit } = useHome();

  async function setCount() {
    const value = Number(counter);
    if (!task || !Number.isInteger(value) || value < 0) return;
    try {
      const updated = await countUsage(token!, task.id, { set: value });
      setTask({ ...task, ...updated });
      setCounter('');
    } catch (err) {
      toast.showError(err);
    }
  }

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
    } catch (err) {
      toast.showError(err);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirmDelete) {
      setConfirmDelete(true); // first tap asks, second tap deletes
      return;
    }
    try {
      await deleteTask(token!, id);
      router.dismissTo('/maintenance');
    } catch (err) {
      toast.showError(err);
    }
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
        <SkeletonList count={2} />
      </Screen>
    );
  }

  const template = findTemplate(task.templateKey);
  const editButton = (
    <HeaderButton
      label={t('common.edit')}
      icon="create-outline"
      tone="outline"
      onPress={() => router.push({ pathname: '/maintenance/[id]/edit', params: { id } })}
    />
  );

  return (
    <Screen>
      <ScreenHeader title={t('maintenance.sectionTitle')} right={canEdit ? editButton : undefined} parent="/maintenance" />

      <View style={styles.gap}>
        <View style={styles.card}>
          <View style={styles.top}>
            <View style={styles.bigIcon}>
              <ThingIcon name={taskThing(task)} size={34} color={colors.accent} />
            </View>
            {task.nextDueAt && <DueBadge nextDueAt={task.nextDueAt} />}
          </View>
          <Text style={styles.title}>{taskTitle(task, t)}</Text>
          {template && <Text style={styles.tip}>{t(`templates.${template.key}.tip`)}</Text>}
          {task.description ? <Text style={styles.tip}>{task.description}</Text> : null}

          {task.appliance ? (
            <Pressable
              onPress={() => router.push({ pathname: '/appliances/[id]', params: { id: task.appliance!.id } })}
              accessibilityRole="link"
            >
              <IconLabel thing icon={CATEGORY_ICON[task.appliance.category]} style={styles.link} text={task.appliance.name} />
            </Pressable>
          ) : (
            <IconLabel icon="home-outline" style={styles.muted} text={t('maintenance.wholeHome')} />
          )}

          <Row label={t('maintenance.fields.interval')} value={taskEvery(task, t)} />
          {task.nextDueAt && <Row label={t('maintenance.fields.nextDue')} value={ltr(task.nextDueAt.slice(0, 10))} />}
          {task.assignee && <Row label={t('maintenance.assignee')} value={task.assignee.name} />}
          {task.triggerType === 'USAGE' && (
            <>
              <UsageMeter task={task} onChanged={(updated) => setTask({ ...task, ...updated })} canEdit={canEdit} />
              {canEdit && (
                <View style={styles.counterRow}>
                  <TextInput
                    style={[styles.input, styles.counterInput]}
                    value={counter}
                    onChangeText={(v) => setCounter(v.replace(/\D/g, ''))}
                    placeholder={String(task.currentUsage)}
                    placeholderTextColor={colors.text3}
                    keyboardType="number-pad"
                    accessibilityLabel={t('maintenance.currentUsage')}
                  />
                  <Pressable style={styles.counterButton} onPress={setCount} accessibilityRole="button">
                    <Text style={styles.counterButtonText}>{t('maintenance.setCounter')}</Text>
                  </Pressable>
                </View>
              )}
              <Text style={styles.muted}>{t('maintenance.usageHelp')}</Text>
            </>
          )}
          <Row
            label={t('maintenance.lastDone')}
            value={task.lastDoneAt ? ltr(task.lastDoneAt.slice(0, 10)) : t('maintenance.never')}
          />
        </View>

        {canEdit && (
          <View style={styles.card}>
            <IconLabel icon="checkmark-circle-outline" style={styles.section} text={t('maintenance.markDone')} />
            <DateField label={t('maintenance.doneOn')} value={doneOn} onChange={setDoneOn} />
            <TextInput
              style={styles.input}
              value={notes}
              onChangeText={setNotes}
              placeholder={t('maintenance.notesPlaceholder')}
              placeholderTextColor={colors.text3}
              accessibilityLabel={t('maintenance.notesPlaceholder')}
            />
            {saved && <Text style={styles.saved}>{t('maintenance.savedDone')}</Text>}
            <Pressable style={[styles.doneButton, busy && styles.busy]} onPress={markDone} disabled={busy} accessibilityRole="button">
              {busy ? <ActivityIndicator color={colors.onPrimary} /> : <IconLabel icon="checkmark-circle" style={styles.doneText} text={t('maintenance.markDone')} />}
            </Pressable>
          </View>
        )}

        <View style={styles.card}>
          <IconLabel icon="time-outline" style={styles.section} text={t('maintenance.history')} />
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

        {canEdit && (
          <Pressable style={styles.deleteButton} onPress={remove} accessibilityRole="button">
            <Text style={styles.deleteText}>{confirmDelete ? t('appliances.confirmDelete') : t('common.delete')}</Text>
          </Pressable>
        )}
      </View>
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  loader: { marginTop: 32 },
  counterRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  counterInput: { width: 110, textAlign: 'center' },
  counterButton: { borderWidth: 1, borderColor: c.accentLine, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10 },
  counterButtonText: { color: c.accent, fontWeight: '700', fontSize: 14 },
  error: { color: c.danger, textAlign: 'center', marginTop: 24 },
  gap: { gap: 16 },
  editButton: { borderWidth: 1, borderColor: c.primary, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  editText: { color: c.accent, fontWeight: '600', fontSize: 14 },
  card: { backgroundColor: c.card, borderRadius: 16, padding: 20, gap: 10, borderWidth: 1, borderColor: c.line },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bigIcon: { width: 60, height: 60, borderRadius: 18, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '700', color: c.text, textAlign: 'auto' },
  tip: { fontSize: 14, color: c.textMid, textAlign: 'auto' },
  link: { fontSize: 15, color: c.accent, fontWeight: '600', textAlign: 'auto' },
  muted: { fontSize: 14, color: c.text2, textAlign: 'auto' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 8 },
  rowLabel: { fontSize: 14, color: c.text2 },
  rowValue: { fontSize: 14, color: c.text, fontWeight: '600' },
  section: { fontSize: 17, fontWeight: '700', color: c.text, textAlign: 'auto' },
  input: {
    borderWidth: 1,
    borderColor: c.line2,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: c.card2,
    textAlign: 'auto',
  },
  saved: { color: c.okText, fontSize: 14, fontWeight: '600', textAlign: 'auto' },
  doneButton: { backgroundColor: c.okSolid, borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
  busy: { opacity: 0.7 },
  doneText: { color: c.onPrimary, fontSize: 16, fontWeight: '600' },
  log: { borderTopWidth: 1, borderTopColor: c.line, paddingTop: 8, gap: 2 },
  logDate: { fontSize: 14, color: c.text, fontWeight: '600', textAlign: 'auto' },
  deleteButton: { paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: c.dangerLine, alignItems: 'center' },
  deleteText: { color: c.danger, fontSize: 15, fontWeight: '600' },
}));
