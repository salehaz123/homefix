import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { isRTL } from '../i18n';
import { dueStatus } from '../lib/schedule';
import { completeTask, taskEvery, taskTitle, type Task } from '../lib/tasks';
import { makeStyles, textDir, useColors, useStatusColors } from '../theme';
import DueBadge from './DueBadge';
import { Icon, taskThing, ThingIcon } from './Icon';
import { Spinner } from './ui';
import { useToast } from './Toast';
import { useHome } from './HomeProvider';
import UsageMeter from './UsageMeter';

/** One maintenance task: tap to open it, or tap ✓ to mark it done today. */
export default function TaskRow({ task, onChanged }: { task: Task; onChanged: (task: Task) => void }) {
  const styles = useStyles();
  const colors = useColors();
  const statusColors = useStatusColors();
  const { t, i18n } = useTranslation();
  const { token } = useAuth();
  const toast = useToast();
  const { canEdit } = useHome();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const { status } = dueStatus(task.nextDueAt);
  const tone = statusColors[status === 'overdue' ? 'alert' : status === 'later' ? 'ok' : 'warn'];
  const iconTone = status === 'later' ? { fg: colors.accent, bg: colors.accentSoft } : tone;
  const dir = textDir(isRTL(i18n.language));

  async function markDone() {
    setBusy(true);
    try {
      const updated = await completeTask(token!, task.id);
      setDone(true);
      setTimeout(() => {
        setDone(false);
        onChanged(updated);
      }, 450);
    } catch (err) {
      toast.showError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.card, done && styles.cardDone]}>
      <View style={styles.top}>
        <Pressable
          style={styles.main}
          onPress={() => router.push({ pathname: '/maintenance/[id]', params: { id: task.id } })}
          accessibilityRole="button"
        >
          <View style={[styles.iconBox, { backgroundColor: iconTone.bg }]}>
            <ThingIcon name={taskThing(task)} size={23} color={iconTone.fg} />
          </View>
          <View style={styles.info}>
            <Text style={[styles.title, dir]} numberOfLines={2}>
              {taskTitle(task, t)}
            </Text>
            <View style={styles.subRow}>
              <Icon name={task.appliance ? 'cube-outline' : 'home-outline'} size={13} color={colors.text2} />
              <Text style={[styles.sub, dir]} numberOfLines={1}>
                {task.appliance ? task.appliance.name : t('maintenance.wholeHome')}
                {' · '}
                {taskEvery(task, t)}
                {task.assignee ? ` · ${t('maintenance.assignedTo', { name: task.assignee.name })}` : ''}
              </Text>
            </View>
            {task.nextDueAt && <DueBadge nextDueAt={task.nextDueAt} />}
          </View>
        </Pressable>
        {canEdit && (
          <Pressable
            style={({ pressed }) => [styles.done, done && styles.doneOn, pressed && styles.donePressed]}
            onPress={markDone}
            disabled={busy || done}
            accessibilityRole="button"
            accessibilityLabel={t('maintenance.markDone')}
          >
            {busy ? <Spinner color={colors.ok} /> : <Icon name="checkmark" size={24} color={done ? colors.onPrimary : colors.ok} />}
          </Pressable>
        )}
      </View>
      {/* Its own row, so the +1 button isn't inside the button that opens the task. */}
      {task.triggerType === 'USAGE' && <UsageMeter task={task} onChanged={onChanged} canEdit={canEdit} />}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  card: {
    gap: 6,
    padding: 12,
    borderRadius: 18,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardDone: { borderColor: c.okLine, backgroundColor: c.okSoft },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, gap: 4 },
  title: { fontSize: 15, fontWeight: '700', color: c.text },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sub: { flexShrink: 1, fontSize: 13, color: c.text2 },
  done: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    borderColor: c.ok,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneOn: { backgroundColor: c.okSolid, borderColor: c.okSolid },
  donePressed: { backgroundColor: c.okSoft },
}));
