import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { listAppliances, type Appliance } from '../lib/appliances';
import { todayYmd } from '../lib/schedule';
import { type Task, type TaskInput, type UsageUnit, USAGE_UNITS } from '../lib/tasks';
import { findTemplate, firstDueDate, templatesFor, type TaskTemplate } from '../lib/templates';
import { isRealDate } from '../lib/warranty';
import DateField from './DateField';
import { makeStyles, useColors } from '../theme';
import { Chip, IconLabel } from './ui';
import { CATEGORY_ICON, taskThing } from './Icon';
import { useHome } from './HomeProvider';

const INTERVALS = [7, 30, 90, 180, 365];
const USAGE_COUNTS = [10, 30, 50, 100];

type Props = {
  initial?: Task; // given when editing
  applianceId?: string; // pre-selected appliance (when opened from an appliance page)
  onSubmit: (data: TaskInput) => Promise<void>;
};

/**
 * Add / edit a maintenance task. Offers recommended tasks for the chosen appliance.
 * A task repeats by time (every 90 days) or by use (every 30 washes), and can be given to someone in the home.
 */
export default function TaskForm({ initial, applianceId: presetAppliance, onSubmit }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const { token } = useAuth();

  const [appliances, setAppliances] = useState<Appliance[]>([]);
  const [applianceId, setApplianceId] = useState<string | null>(initial?.appliance?.id ?? presetAppliance ?? null);
  const [templateKey, setTemplateKey] = useState<string | null>(initial?.templateKey ?? null);
  const [title, setTitle] = useState(initial && !findTemplate(initial.templateKey) ? initial.title : '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const { info } = useHome();
  const [kind, setKind] = useState<'TIME' | 'USAGE'>(initial?.triggerType ?? 'TIME');
  const [intervalDays, setIntervalDays] = useState(String(initial?.intervalDays ?? 30));
  const [nextDueAt, setNextDueAt] = useState(initial?.nextDueAt?.slice(0, 10) ?? todayYmd());
  const [usageUnit, setUsageUnit] = useState<UsageUnit>(initial?.usageUnit ?? 'CYCLES');
  const [usageInterval, setUsageInterval] = useState(String(initial?.usageInterval ?? 30));
  const [currentUsage, setCurrentUsage] = useState(String(initial?.currentUsage ?? 0));
  const [assigneeId, setAssigneeId] = useState<string | null>(initial?.assignee?.id ?? null);
  const members = info?.members ?? [];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    listAppliances(token!).then(setAppliances).catch(() => setAppliances([]));
  }, [token]);

  const appliance = appliances.find((a) => a.id === applianceId) ?? null;
  const suggestions = templatesFor(appliance?.category ?? null);
  const template = findTemplate(templateKey);

  function chooseTemplate(tpl: TaskTemplate) {
    setTemplateKey(tpl.key);
    setKind('TIME'); // ready-made tasks repeat by time
    setTitle('');
    setIntervalDays(String(tpl.intervalDays));
    setNextDueAt(firstDueDate(tpl));
  }

  function chooseAppliance(id: string | null) {
    setApplianceId(id);
    setTemplateKey(null); // recommendations depend on the appliance
  }

  async function save() {
    const days = Number(intervalDays);
    const uses = Number(usageInterval);
    const count = Number(currentUsage || 0);
    const finalTitle = template && kind === 'TIME' ? t(`templates.${template.key}.title`) : title.trim();
    if (!finalTitle) return setError(t('maintenance.errors.TITLE_REQUIRED'));
    if (kind === 'TIME') {
      if (!Number.isInteger(days) || days < 1 || days > 3650) return setError(t('maintenance.errors.INTERVAL_INVALID'));
      if (!isRealDate(nextDueAt)) return setError(t('appliances.errors.DATE_INVALID'));
    } else if (!Number.isInteger(uses) || uses < 1 || uses > 100_000 || !Number.isInteger(count) || count < 0) {
      return setError(t('maintenance.errors.INTERVAL_INVALID'));
    }

    setError('');
    setBusy(true);
    try {
      await onSubmit({
        title: finalTitle,
        description: description.trim() || null,
        templateKey: template && kind === 'TIME' ? template.key : null,
        applianceId,
        assigneeId,
        triggerType: kind,
        ...(kind === 'TIME'
          ? { intervalDays: days, nextDueAt }
          : { usageUnit, usageInterval: uses, currentUsage: count, today: todayYmd() }),
      });
    } catch {
      setError(t('auth.errors.SERVER_ERROR'));
      setBusy(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.label}>{t('maintenance.fields.appliance')}</Text>
      <View style={styles.chips}>
        <Chip icon="home-outline" label={t('maintenance.wholeHome')} active={!applianceId} onPress={() => chooseAppliance(null)} />
        {appliances.map((a) => (
          <Chip
            key={a.id}
            thing={CATEGORY_ICON[a.category]}
            label={a.name}
            active={applianceId === a.id}
            onPress={() => chooseAppliance(a.id)}
          />
        ))}
      </View>

      {suggestions.length > 0 && (
        <>
          <IconLabel icon="star-outline" style={styles.label} text={t('maintenance.recommended')} />
          <View style={styles.chips}>
            {suggestions.map((tpl) => (
              <Chip
                key={tpl.key}
                thing={taskThing({ templateKey: tpl.key, appliance: null })}
                label={t(`templates.${tpl.key}.title`)}
                active={templateKey === tpl.key}
                onPress={() => chooseTemplate(tpl)}
              />
            ))}
            <Chip icon="create-outline" label={t('maintenance.custom')} active={!templateKey} onPress={() => setTemplateKey(null)} />
          </View>
        </>
      )}

      {template && kind === 'TIME' ? (
        <View style={styles.tip}>
          <IconLabel
            thing
            icon={taskThing({ templateKey: template.key, appliance: null })}
            style={styles.tipTitle}
            text={t(`templates.${template.key}.title`)}
          />
          <Text style={styles.tipText}>{t(`templates.${template.key}.tip`)}</Text>
        </View>
      ) : (
        <View>
          <Text style={styles.label}>{t('maintenance.fields.title')}</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder={t('maintenance.placeholders.title')}
            placeholderTextColor={colors.text3}
            accessibilityLabel={t('maintenance.fields.title')}
          />
        </View>
      )}

      <View style={styles.kindRow}>
        {(['TIME', 'USAGE'] as const).map((k) => (
          <Pressable
            key={k}
            style={[styles.kind, kind === k && styles.kindActive]}
            onPress={() => setKind(k)}
            accessibilityRole="radio"
            accessibilityState={{ selected: kind === k, checked: kind === k }}
            aria-checked={kind === k}
          >
            <Text style={[styles.kindText, kind === k && styles.kindTextActive]}>
              {k === 'TIME' ? t('maintenance.kindTime') : t('maintenance.kindUsage')}
            </Text>
          </Pressable>
        ))}
      </View>

      {kind === 'TIME' ? (
        <>
        <Text style={styles.label}>{t('maintenance.fields.interval')}</Text>
        <View style={styles.chips}>
          {INTERVALS.map((d) => (
            <Chip
              key={d}
              label={t(`maintenance.intervals.${d}`)}
              active={intervalDays === String(d)}
              onPress={() => setIntervalDays(String(d))}
            />
          ))}
        </View>
        <View style={styles.row}>
          <Text style={styles.inline}>{t('maintenance.everyPrefix')}</Text>
          <TextInput
            style={[styles.input, styles.days]}
            value={intervalDays}
            onChangeText={(v) => setIntervalDays(v.replace(/\D/g, ''))}
            keyboardType="number-pad"
            accessibilityLabel={t('maintenance.fields.interval')}
          />
          <Text style={styles.inline}>{t('maintenance.daysSuffix')}</Text>
        </View>

        <DateField label={t('maintenance.fields.nextDue')} value={nextDueAt} onChange={setNextDueAt} />
        </>
      ) : (
        <>
          <Text style={styles.hint}>{t('maintenance.usageExamples')}</Text>
          <View style={styles.chips}>
            {USAGE_UNITS.map((u) => (
              <Chip key={u} label={t(`maintenance.unitChoice.${u}`)} active={usageUnit === u} onPress={() => setUsageUnit(u)} />
            ))}
          </View>
          <Text style={styles.label}>{t('maintenance.usageInterval')}</Text>
          <View style={styles.chips}>
            {USAGE_COUNTS.map((n) => (
              <Chip
                key={n}
                label={t('maintenance.everyUsage', { count: n, unit: t(`maintenance.unit.${usageUnit}`) })}
                active={usageInterval === String(n)}
                onPress={() => setUsageInterval(String(n))}
              />
            ))}
          </View>
          <View style={styles.row}>
            <Text style={styles.inline}>{t('maintenance.everyPrefix')}</Text>
            <TextInput
              style={[styles.input, styles.days]}
              value={usageInterval}
              onChangeText={(v) => setUsageInterval(v.replace(/\D/g, ''))}
              keyboardType="number-pad"
              accessibilityLabel={t('maintenance.usageInterval')}
            />
            <Text style={styles.inline}>{t(`maintenance.unit.${usageUnit}`)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.inline}>{t('maintenance.currentUsage')}</Text>
            <TextInput
              style={[styles.input, styles.days]}
              value={currentUsage}
              onChangeText={(v) => setCurrentUsage(v.replace(/\D/g, ''))}
              keyboardType="number-pad"
              accessibilityLabel={t('maintenance.currentUsage')}
            />
          </View>
        </>
      )}

      {members.length > 1 && (
        <>
          <Text style={styles.label}>{t('maintenance.assignee')}</Text>
          <View style={styles.chips}>
            <Chip icon="people-outline" label={t('maintenance.anyone')} active={!assigneeId} onPress={() => setAssigneeId(null)} />
            {members.map((m) => (
              <Chip key={m.id} icon="person-outline" label={m.name} active={assigneeId === m.id} onPress={() => setAssigneeId(m.id)} />
            ))}
          </View>
        </>
      )}

      <View>
        <Text style={styles.label}>{t('maintenance.fields.description')}</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          value={description}
          onChangeText={setDescription}
          multiline
          accessibilityLabel={t('maintenance.fields.description')}
        />
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable style={[styles.button, busy && styles.busy]} onPress={save} disabled={busy} accessibilityRole="button">
        {busy ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.buttonText}>{t('common.save')}</Text>}
      </Pressable>
    </View>
  );
}


const useStyles = makeStyles((c) => ({
  card: { backgroundColor: c.card, borderRadius: 16, padding: 20, gap: 12, borderWidth: 1, borderColor: c.line },
  label: { fontSize: 13, fontWeight: '600', color: c.textMid, marginBottom: 2, textAlign: 'auto' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: c.line2, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  chipActive: { backgroundColor: c.primary, borderColor: c.primary },
  chipText: { fontSize: 13, color: c.textMid },
  chipTextActive: { color: c.onPrimary, fontWeight: '600' },
  tip: { backgroundColor: c.accentSoft, borderRadius: 12, padding: 14, gap: 4 },
  tipTitle: { fontSize: 15, fontWeight: '700', color: c.accent, textAlign: 'auto' },
  tipText: { fontSize: 14, color: c.accent, textAlign: 'auto' },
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
  multiline: { minHeight: 70, textAlignVertical: 'top' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  inline: { fontSize: 14, color: c.textMid },
  days: { width: 80, textAlign: 'center' },
  hint: { fontSize: 13, color: c.text2, textAlign: 'auto' },
  kindRow: { flexDirection: 'row', backgroundColor: c.card2, borderRadius: 12, padding: 4, gap: 4, borderWidth: 1, borderColor: c.line },
  kind: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  kindActive: { backgroundColor: c.primary },
  kindText: { fontSize: 14, fontWeight: '700', color: c.textMid },
  kindTextActive: { color: c.onPrimary },
  error: { color: c.danger, fontSize: 14, textAlign: 'auto' },
  button: { backgroundColor: c.primary, borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  busy: { opacity: 0.7 },
  buttonText: { color: c.onPrimary, fontSize: 16, fontWeight: '600' },
}));
