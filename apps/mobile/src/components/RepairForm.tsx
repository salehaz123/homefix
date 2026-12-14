import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { CATEGORY_ICONS, listAppliances, type Appliance } from '../lib/appliances';
import { REPAIR_STATUSES, STATUS_ICONS, toInput, type Repair, type RepairInput, type RepairStatus } from '../lib/repairs';
import { todayYmd } from '../lib/schedule';
import { isRealDate } from '../lib/warranty';
import DateField from './DateField';

type Props = {
  initial?: Repair; // given when editing
  applianceId?: string; // pre-selected appliance
  title?: string; // pre-filled "what happened" (e.g. from a troubleshooting guide)
  details?: string; // pre-filled details (e.g. from the assistant)
  onSubmit: (data: RepairInput) => Promise<void>;
};

/** Report a fault or log a repair: what happened, status, dates, cost and the technician. */
export default function RepairForm({ initial, applianceId: preset, title: presetTitle, details: presetDetails, onSubmit }: Props) {
  const { t } = useTranslation();
  const { token } = useAuth();
  const start = initial ? toInput(initial) : null;

  const [appliances, setAppliances] = useState<Appliance[] | null>(null);
  const [applianceId, setApplianceId] = useState(start?.applianceId ?? preset ?? '');
  const [title, setTitle] = useState(start?.title ?? presetTitle ?? '');
  const [description, setDescription] = useState(start?.description ?? presetDetails ?? '');
  const [status, setStatus] = useState<RepairStatus>(start?.status ?? 'OPEN');
  const [reportedAt, setReportedAt] = useState(start?.reportedAt ?? todayYmd());
  const [fixedAt, setFixedAt] = useState(start?.fixedAt ?? '');
  const [cost, setCost] = useState(start?.cost != null ? String(start.cost) : '');
  const [technicianName, setTechnicianName] = useState(start?.technicianName ?? '');
  const [technicianPhone, setTechnicianPhone] = useState(start?.technicianPhone ?? '');
  const [company, setCompany] = useState(start?.company ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    listAppliances(token!).then(setAppliances).catch(() => setAppliances([]));
  }, [token]);

  function chooseStatus(s: RepairStatus) {
    setStatus(s);
    if (s === 'FIXED' && !fixedAt) setFixedAt(todayYmd()); // usually fixed today
  }

  async function save() {
    const costNumber = cost.trim() === '' ? null : Number(cost.replace(',', '.'));
    if (!applianceId) return setError(t('repairs.errors.APPLIANCE_REQUIRED'));
    if (!title.trim()) return setError(t('repairs.errors.TITLE_REQUIRED'));
    if (!isRealDate(reportedAt) || (fixedAt && !isRealDate(fixedAt))) return setError(t('appliances.errors.DATE_INVALID'));
    if (fixedAt && fixedAt < reportedAt) return setError(t('repairs.errors.FIXED_BEFORE_REPORTED'));
    if (costNumber !== null && (Number.isNaN(costNumber) || costNumber < 0 || !/^\d+([.,]\d{1,2})?$/.test(cost.trim()))) {
      return setError(t('repairs.errors.COST_INVALID'));
    }
    if (technicianPhone.trim() && !/^[+\d][\d\s-]{5,19}$/.test(technicianPhone.trim())) {
      return setError(t('repairs.errors.PHONE_INVALID'));
    }

    setError('');
    setBusy(true);
    try {
      await onSubmit({
        applianceId,
        title: title.trim(),
        description: description.trim() || null,
        status,
        reportedAt,
        fixedAt: status === 'FIXED' ? fixedAt || null : null,
        cost: costNumber,
        technicianName: technicianName.trim() || null,
        technicianPhone: technicianPhone.trim() || null,
        company: company.trim() || null,
      });
    } catch {
      setError(t('auth.errors.SERVER_ERROR'));
      setBusy(false);
    }
  }

  if (!appliances) return <ActivityIndicator size="large" color="#1E40AF" style={styles.loader} />;

  if (appliances.length === 0) {
    // Can't log a repair without an appliance.
    return (
      <View style={styles.card}>
        <Text style={styles.muted}>{t('repairs.needAppliance')}</Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.label}>{t('repairs.fields.appliance')}</Text>
      <View style={styles.chips}>
        {appliances.map((a) => (
          <Chip
            key={a.id}
            label={`${CATEGORY_ICONS[a.category]} ${a.name}`}
            active={applianceId === a.id}
            onPress={() => setApplianceId(a.id)}
          />
        ))}
      </View>

      <Field label={t('repairs.fields.title')} value={title} onChange={setTitle} placeholder={t('repairs.placeholders.title')} />
      <Field
        label={t('repairs.fields.description')}
        value={description}
        onChange={setDescription}
        placeholder={t('repairs.placeholders.description')}
        multiline
      />

      <Text style={styles.label}>{t('repairs.fields.status')}</Text>
      <View style={styles.chips}>
        {REPAIR_STATUSES.map((s) => (
          <Chip key={s} label={`${STATUS_ICONS[s]} ${t(`repairs.status.${s}`)}`} active={status === s} onPress={() => chooseStatus(s)} />
        ))}
      </View>

      <View style={styles.row}>
        <DateField label={t('repairs.fields.reportedAt')} value={reportedAt} onChange={setReportedAt} />
        {status === 'FIXED' && <DateField label={t('repairs.fields.fixedAt')} value={fixedAt} onChange={setFixedAt} />}
      </View>

      <Field label={`${t('repairs.fields.cost')} (₪)`} value={cost} onChange={setCost} placeholder="0.00" keyboard="decimal-pad" />

      <Text style={styles.section}>👷 {t('repairs.technician')}</Text>
      <View style={styles.row}>
        <Field label={t('repairs.fields.technicianName')} value={technicianName} onChange={setTechnicianName} half />
        <Field
          label={t('repairs.fields.technicianPhone')}
          value={technicianPhone}
          onChange={setTechnicianPhone}
          placeholder="050-1234567"
          keyboard="phone-pad"
          half
        />
      </View>
      <Field label={t('repairs.fields.company')} value={company} onChange={setCompany} />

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

function Field(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  half?: boolean;
  multiline?: boolean;
  keyboard?: 'decimal-pad' | 'phone-pad';
}) {
  return (
    <View style={props.half ? styles.half : undefined}>
      <Text style={styles.label}>{props.label}</Text>
      <TextInput
        style={[styles.input, props.multiline && styles.multiline]}
        value={props.value}
        onChangeText={props.onChange}
        placeholder={props.placeholder}
        placeholderTextColor="#94A3B8"
        multiline={props.multiline}
        keyboardType={props.keyboard}
        accessibilityLabel={props.label}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: 32 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, gap: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  label: { fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 2, textAlign: 'auto' },
  section: { fontSize: 15, fontWeight: '700', color: '#0F172A', marginTop: 4, textAlign: 'auto' },
  muted: { fontSize: 14, color: '#64748B', textAlign: 'auto' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  chipActive: { backgroundColor: '#1E40AF', borderColor: '#1E40AF' },
  chipText: { fontSize: 13, color: '#334155' },
  chipTextActive: { color: '#FFFFFF', fontWeight: '600' },
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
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
  error: { color: '#B91C1C', fontSize: 14, textAlign: 'auto' },
  button: { backgroundColor: '#1E40AF', borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  busy: { opacity: 0.7 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
