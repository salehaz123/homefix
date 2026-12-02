import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { CATEGORY_ICONS, listAppliances, type Appliance } from '../lib/appliances';
import { todayYmd } from '../lib/schedule';
import { type Task, type TaskInput } from '../lib/tasks';
import { findTemplate, firstDueDate, templatesFor, type TaskTemplate } from '../lib/templates';
import { isRealDate } from '../lib/warranty';
import DateField from './DateField';

const INTERVALS = [7, 30, 90, 180, 365];

type Props = {
  initial?: Task; // given when editing
  applianceId?: string; // pre-selected appliance (when opened from an appliance page)
  onSubmit: (data: TaskInput) => Promise<void>;
};

/** Add / edit a maintenance task. Offers recommended tasks for the chosen appliance. */
export default function TaskForm({ initial, applianceId: presetAppliance, onSubmit }: Props) {
  const { t } = useTranslation();
  const { token } = useAuth();

  const [appliances, setAppliances] = useState<Appliance[]>([]);
  const [applianceId, setApplianceId] = useState<string | null>(initial?.appliance?.id ?? presetAppliance ?? null);
  const [templateKey, setTemplateKey] = useState<string | null>(initial?.templateKey ?? null);
  const [title, setTitle] = useState(initial && !findTemplate(initial.templateKey) ? initial.title : '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [intervalDays, setIntervalDays] = useState(String(initial?.intervalDays ?? 30));
  const [nextDueAt, setNextDueAt] = useState(initial?.nextDueAt.slice(0, 10) ?? todayYmd());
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
    const finalTitle = template ? t(`templates.${template.key}.title`) : title.trim();
    if (!finalTitle) return setError(t('maintenance.errors.TITLE_REQUIRED'));
    if (!Number.isInteger(days) || days < 1 || days > 3650) return setError(t('maintenance.errors.INTERVAL_INVALID'));
    if (!isRealDate(nextDueAt)) return setError(t('appliances.errors.DATE_INVALID'));

    setError('');
    setBusy(true);
    try {
      await onSubmit({
        title: finalTitle,
        description: description.trim() || null,
        templateKey: template ? template.key : null,
        applianceId,
        intervalDays: days,
        nextDueAt,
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
        <Chip label={`🏠 ${t('maintenance.wholeHome')}`} active={!applianceId} onPress={() => chooseAppliance(null)} />
        {appliances.map((a) => (
          <Chip
            key={a.id}
            label={`${CATEGORY_ICONS[a.category]} ${a.name}`}
            active={applianceId === a.id}
            onPress={() => chooseAppliance(a.id)}
          />
        ))}
      </View>

      {suggestions.length > 0 && (
        <>
          <Text style={styles.label}>⭐ {t('maintenance.recommended')}</Text>
          <View style={styles.chips}>
            {suggestions.map((tpl) => (
              <Chip
                key={tpl.key}
                label={`${tpl.icon} ${t(`templates.${tpl.key}.title`)}`}
                active={templateKey === tpl.key}
                onPress={() => chooseTemplate(tpl)}
              />
            ))}
            <Chip label={`✏️ ${t('maintenance.custom')}`} active={!templateKey} onPress={() => setTemplateKey(null)} />
          </View>
        </>
      )}

      {template ? (
        <View style={styles.tip}>
          <Text style={styles.tipTitle}>
            {template.icon} {t(`templates.${template.key}.title`)}
          </Text>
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
            placeholderTextColor="#94A3B8"
            accessibilityLabel={t('maintenance.fields.title')}
          />
        </View>
      )}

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
        {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>{t('common.save')}</Text>}
      </Pressable>
    </View>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, gap: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  label: { fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 2, textAlign: 'auto' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  chipActive: { backgroundColor: '#1E40AF', borderColor: '#1E40AF' },
  chipText: { fontSize: 13, color: '#334155' },
  chipTextActive: { color: '#FFFFFF', fontWeight: '600' },
  tip: { backgroundColor: '#EFF6FF', borderRadius: 12, padding: 14, gap: 4 },
  tipTitle: { fontSize: 15, fontWeight: '700', color: '#1E3A8A', textAlign: 'auto' },
  tipText: { fontSize: 14, color: '#1E40AF', textAlign: 'auto' },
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
  multiline: { minHeight: 70, textAlignVertical: 'top' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  inline: { fontSize: 14, color: '#334155' },
  days: { width: 80, textAlign: 'center' },
  error: { color: '#B91C1C', fontSize: 14, textAlign: 'auto' },
  button: { backgroundColor: '#1E40AF', borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  busy: { opacity: 0.7 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
