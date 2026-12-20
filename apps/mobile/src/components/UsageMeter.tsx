import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { isRTL } from '../i18n';
import { countUsage, usageProgress, type Task } from '../lib/tasks';
import { makeStyles, textDir, useColors } from '../theme';
import { useToast } from './Toast';
import { Spinner } from './ui';

/** "27 of 30 runs" with a bar, and a +1 button for a by-use task. */
export default function UsageMeter({
  task,
  onChanged,
  canEdit = true,
}: {
  task: Task;
  onChanged: (task: Task) => void;
  canEdit?: boolean;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const { token } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const progress = usageProgress(task);
  const reached = progress >= 1;
  const unit = t(`maintenance.unit.${task.usageUnit ?? 'USES'}`);

  async function addOne() {
    setBusy(true);
    try {
      onChanged(await countUsage(token!, task.id, { add: 1 }));
    } catch (err) {
      toast.showError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.texts}>
        <Text style={[styles.count, reached && styles.countReached, textDir(isRTL(i18n.language))]}>
          {t('maintenance.usageCount', { count: task.currentUsage, total: task.usageInterval, unit })}
        </Text>
        <View style={styles.track}>
          <View
            style={[styles.fill, { width: `${Math.round(progress * 100)}%`, backgroundColor: reached ? colors.danger : colors.accent }]}
          />
        </View>
      </View>
      {canEdit && (
        <Pressable
          style={({ pressed }) => [styles.plus, pressed && styles.pressed]}
          onPress={addOne}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={t('maintenance.addUseLabel')}
        >
          {busy ? <Spinner color={colors.accent} /> : <Text style={styles.plusText}>{t('maintenance.addUse')}</Text>}
        </Pressable>
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  texts: { flex: 1, gap: 4 },
  count: { fontSize: 12.5, fontWeight: '700', color: c.textMid },
  countReached: { color: c.danger },
  track: { height: 6, borderRadius: 3, backgroundColor: c.line, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  plus: {
    minWidth: 44,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: c.accentLine,
    backgroundColor: c.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  pressed: { opacity: 0.7 },
  plusText: { fontSize: 14, fontWeight: '800', color: c.accent, writingDirection: 'ltr' },
}));
