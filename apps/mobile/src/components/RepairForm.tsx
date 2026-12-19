import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { isRTL } from '../i18n';
import { listAppliances, type Appliance } from '../lib/appliances';
import { problemsFor, STEPS_PER_PROBLEM, type Problem } from '../lib/guides';
import {
  formatShekel,
  knownTechnicians,
  listRepairs,
  recentFix,
  REPAIR_STATUSES,
  toInput,
  type Repair,
  type RepairInput,
  type RepairStatus,
  type Technician,
} from '../lib/repairs';
import { todayYmd } from '../lib/schedule';
import { isRealDate, warrantyStatus } from '../lib/warranty';
import { makeStyles, textDir, useColors, useStatusColors } from '../theme';
import DateField from './DateField';
import { CategoryIcon, CATEGORY_ICON, Icon, REPAIR_STATUS_ICON, type IconName } from './Icon';
import WarrantyBadge from './WarrantyBadge';
import { Chip, Spinner } from './ui';

type Props = {
  initial?: Repair; // given when editing
  applianceId?: string; // pre-selected appliance
  title?: string; // pre-filled "what happened" (e.g. from a troubleshooting guide)
  details?: string; // pre-filled details (e.g. from the assistant)
  onSubmit: (data: RepairInput) => Promise<void>;
};

const STATUS_TONE: Record<RepairStatus, 'alert' | 'warn' | 'ok'> = { OPEN: 'alert', IN_PROGRESS: 'warn', FIXED: 'ok' };

// Keeps a date or phone number left-to-right inside Arabic/Hebrew text.
const ltr = (s: string) => `\u2066${s}\u2069`;
// Lets a name in another language sit inside a sentence without scrambling it.
const isolate = (s: string) => `\u2068${s}\u2069`;

/**
 * Report a fault or log a repair, in three short steps:
 * 1. what happened (with the appliance's warranty, a "fixed recently" warning and common problems as quick picks),
 * 2. status, dates and cost, 3. the technician (earlier technicians are one tap).
 * A new report also shows what to try before calling a technician; on a computer that sits in a side panel.
 */
export default function RepairForm({ initial, applianceId: preset, title: presetTitle, details: presetDetails, onSubmit }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const tones = useStatusColors();
  const { t, i18n } = useTranslation();
  const { token } = useAuth();
  const { width } = useWindowDimensions();
  const wide = width >= 1000;
  const dir = textDir(isRTL(i18n.language));
  const start = initial ? toInput(initial) : null;

  const [appliances, setAppliances] = useState<Appliance[] | null>(null);
  const [history, setHistory] = useState<Repair[]>([]);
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
  const [problemKey, setProblemKey] = useState<string | null>(null);
  const [tipsOpen, setTipsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    listAppliances(token!)
      .then((list) => {
        setAppliances(list);
        // Only one appliance: nothing to choose.
        if (list.length === 1) setApplianceId((id) => id || list[0].id);
      })
      .catch(() => setAppliances([]));
    listRepairs(token!)
      .then(setHistory)
      .catch(() => setHistory([]));
  }, [token]);

  const appliance = appliances?.find((a) => a.id === applianceId) ?? null;
  const problems: Problem[] = appliance ? problemsFor(appliance.category) : [];
  const tipsProblem = problems.find((p) => p.key === problemKey) ?? problems[0] ?? null;
  const repeat = appliance ? recentFix(history, appliance.id, todayYmd(), initial?.id) : null;
  const technicians = useMemo(() => knownTechnicians(history), [history]);
  const pastRepairs = appliance
    ? history.filter((r) => r.appliance.id === appliance.id && r.id !== initial?.id).slice(0, 3)
    : [];
  const isNewReport = !initial;

  function chooseAppliance(id: string) {
    setApplianceId(id);
    setProblemKey(null);
  }

  function chooseProblem(p: Problem) {
    const label = t(`guides.${p.key}.title`);
    if (problemKey === p.key) {
      setProblemKey(null);
      if (title === label) setTitle('');
      return;
    }
    setProblemKey(p.key);
    // Fill "what happened" unless the user already wrote their own words.
    const current = problems.find((q) => t(`guides.${q.key}.title`) === title);
    if (!title.trim() || current) setTitle(label);
  }

  function chooseStatus(s: RepairStatus) {
    setStatus(s);
    if (s === 'FIXED' && !fixedAt) setFixedAt(todayYmd()); // usually fixed today
  }

  function chooseTechnician(tech: Technician) {
    setTechnicianName(tech.name);
    setTechnicianPhone(tech.phone ?? '');
    setCompany(tech.company ?? '');
  }
  const sameTech = (tech: Technician) =>
    technicianName.trim().toLowerCase() === tech.name.toLowerCase() &&
    technicianPhone.replace(/\D/g, '') === (tech.phone ?? '').replace(/\D/g, '');

  async function save() {
    const costNumber = cost.trim() === '' ? null : Number(cost.replace(',', '.'));
    if (!applianceId) return setError(t('repairs.errors.APPLIANCE_REQUIRED'));
    if (!title.trim()) return setError(t('repairs.errors.TITLE_REQUIRED'));
    if (!isRealDate(reportedAt) || (status === 'FIXED' && fixedAt && !isRealDate(fixedAt))) {
      return setError(t('appliances.errors.DATE_INVALID'));
    }
    if (status === 'FIXED' && fixedAt && fixedAt < reportedAt) return setError(t('repairs.errors.FIXED_BEFORE_REPORTED'));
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

  if (!appliances) {
    return (
      <View style={styles.loader}>
        <Spinner color={colors.accent} />
      </View>
    );
  }

  if (appliances.length === 0) {
    // Can't log a repair without an appliance.
    return (
      <View style={styles.section}>
        <Text style={styles.muted}>{t('repairs.needAppliance')}</Text>
        <Pressable style={styles.outline} onPress={() => router.push('/appliances/new')} accessibilityRole="button">
          <Icon name="add" size={18} color={colors.accent} />
          <Text style={styles.outlineText}>{t('appliances.add')}</Text>
        </Pressable>
      </View>
    );
  }

  // ---- Pieces ----

  const warrantyNote = (() => {
    if (!appliance?.warrantyUntil) return null;
    const { status: w } = warrantyStatus(appliance.warrantyUntil);
    const date = ltr(appliance.warrantyUntil.slice(0, 10));
    if (w === 'active' || w === 'expiring') {
      const text = appliance.brand
        ? t('repairs.form.warrantyOn', { date, brand: appliance.brand })
        : t('repairs.form.warrantyOnNoBrand', { date });
      return <Notice tone="ok" icon="shield-checkmark" text={text} />;
    }
    return <Notice tone="neutral" icon="shield-outline" text={t('repairs.form.warrantyEnded', { date })} />;
  })();

  const repeatNote = repeat ? (
    <Notice
      tone="warn"
      icon="repeat"
      text={
        repeat.repair.technicianName
          ? t('repairs.form.repeat', { name: isolate(repeat.repair.technicianName), days: repeat.daysAgo })
          : t('repairs.form.repeatNoName', { days: repeat.daysAgo })
      }
      action={
        repeat.repair.technicianName
          ? {
              label: repeat.repair.technicianPhone ?? repeat.repair.technicianName,
              onPress: () =>
                chooseTechnician({
                  name: repeat.repair.technicianName!,
                  phone: repeat.repair.technicianPhone,
                  company: repeat.repair.company,
                }),
            }
          : undefined
      }
    />
  ) : null;

  const tips =
    isNewReport && appliance && tipsProblem ? (
      <View style={styles.tips}>
        <Pressable
          style={styles.tipsHead}
          onPress={() => setTipsOpen((o) => !o)}
          disabled={wide}
          accessibilityRole="button"
          accessibilityState={{ expanded: wide || tipsOpen }}
        >
          <Icon name="bulb-outline" size={18} color={colors.warn} />
          <Text style={styles.tipsTitle}>{t('repairs.form.tryFirst')}</Text>
          {!wide && (
            <View style={styles.tipsToggle}>
              <Text style={styles.tipsToggleText}>{tipsOpen ? t('repairs.form.hideTips') : t('repairs.form.showTips')}</Text>
              <Icon name={tipsOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.accent} />
            </View>
          )}
        </Pressable>
        {(wide || tipsOpen) && (
          <>
            <Text style={[styles.tipsProblem, dir]}>{t(`guides.${tipsProblem.key}.title`)}</Text>
            {Array.from({ length: STEPS_PER_PROBLEM }, (_, i) => (
              <View key={i} style={styles.tipRow}>
                <Icon name="checkmark-circle" size={16} color={colors.ok} />
                <Text style={[styles.tipText, dir]}>{t(`guides.${tipsProblem.key}.s${i + 1}`)}</Text>
              </View>
            ))}
            <View style={styles.callIf}>
              <Icon name="person-outline" size={14} color={colors.warnText} />
              <Text style={[styles.callIfText, dir]}>
                {t('knowledge.callIfLabel')}: {t(`guides.${tipsProblem.key}.callIf`)}
              </Text>
            </View>
            <View style={styles.tipButtons}>
              <Pressable
                style={styles.outline}
                onPress={() =>
                  router.push({
                    pathname: '/assistant',
                    params: { q: `${appliance.name}: ${title.trim() || t(`guides.${tipsProblem.key}.title`)}` },
                  })
                }
                accessibilityRole="button"
              >
                <Icon name="sparkles-outline" size={16} color={colors.accent} />
                <Text style={styles.outlineText}>{t('repairs.form.askAssistant')}</Text>
              </Pressable>
              <Pressable
                style={styles.outline}
                onPress={() => router.push({ pathname: '/knowledge', params: { category: appliance.category } })}
                accessibilityRole="link"
              >
                <Icon name="book-outline" size={16} color={colors.accent} />
                <Text style={styles.outlineText}>{t('repairs.form.openGuide')}</Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
    ) : null;

  const step1 = (
    <Section number={1} title={t('repairs.form.step1')}>
      <Label text={t('repairs.fields.appliance')} />
      <View style={styles.chips}>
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

      {/* On a computer these sit in the side panel. */}
      {!wide && repeatNote}
      {!wide && warrantyNote}

      {problems.length > 0 && (
        <>
          <Label text={t('repairs.form.common', { kind: t(`categories.${appliance!.category}`) })} />
          <View style={styles.chips}>
            {problems.map((p) => (
              <Chip key={p.key} label={t(`guides.${p.key}.short`)} active={problemKey === p.key} onPress={() => chooseProblem(p)} />
            ))}
          </View>
        </>
      )}

      <Field
        label={t('repairs.fields.title')}
        value={title}
        onChange={setTitle}
        placeholder={t('repairs.form.titlePlaceholder')}
      />
      <Field
        label={t('repairs.fields.description')}
        value={description}
        onChange={setDescription}
        placeholder={t('repairs.form.detailsPlaceholder')}
        multiline
      />
    </Section>
  );

  const step2 = (
    <Section number={2} title={t('repairs.form.step2')}>
      <Label text={t('repairs.fields.status')} />
      <View style={styles.statusRow}>
        {REPAIR_STATUSES.map((s) => {
          const active = status === s;
          const tone = tones[STATUS_TONE[s]];
          return (
            <Pressable
              key={s}
              onPress={() => chooseStatus(s)}
              style={[styles.statusTile, active && { backgroundColor: tone.bg, borderColor: tone.fg }]}
              accessibilityRole="radio"
              accessibilityState={{ selected: active, checked: active }}
              aria-checked={active}
            >
              <Icon name={REPAIR_STATUS_ICON[s]} size={20} color={active ? tone.fg : colors.text3} />
              <Text style={[styles.statusText, active && { color: tone.fg }]} numberOfLines={1}>
                {t(`repairs.status.${s}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.row}>
        <View style={styles.half}>
          <DateField label={t('repairs.fields.reportedAt')} value={reportedAt} onChange={setReportedAt} />
        </View>
        {status === 'FIXED' && (
          <View style={styles.half}>
            <DateField label={t('repairs.fields.fixedAt')} value={fixedAt} onChange={setFixedAt} />
          </View>
        )}
      </View>

      <Label text={t('repairs.fields.cost')} />
      <View style={styles.money}>
        <Text style={styles.moneySign}>{t('repairs.form.costPrefix')}</Text>
        <TextInput
          style={styles.moneyInput}
          value={cost}
          onChangeText={setCost}
          placeholder="0.00"
          placeholderTextColor={colors.text3}
          keyboardType="decimal-pad"
          accessibilityLabel={t('repairs.fields.cost')}
        />
      </View>
    </Section>
  );

  const step3 = (
    <Section number={3} title={t('repairs.form.step3')}>
      {technicians.length > 0 && (
        <View style={styles.chips}>
          {technicians.map((tech) => (
            <Chip
              key={`${tech.name}|${tech.phone}`}
              icon="person"
              label={tech.phone ? `${isolate(tech.name)} · ${ltr(tech.phone)}` : tech.name}
              active={sameTech(tech)}
              onPress={() => chooseTechnician(tech)}
            />
          ))}
          <Chip
            icon="person-add-outline"
            label={t('repairs.form.newTechnician')}
            active={false}
            onPress={() => {
              setTechnicianName('');
              setTechnicianPhone('');
              setCompany('');
            }}
          />
        </View>
      )}
      <View style={styles.row}>
        <Field label={t('repairs.fields.technicianName')} value={technicianName} onChange={setTechnicianName} half />
        <Field
          label={t('repairs.fields.technicianPhone')}
          value={technicianPhone}
          onChange={setTechnicianPhone}
          placeholder="050-1234567"
          keyboard="phone-pad"
          half
          ltr
        />
      </View>
      <Field label={t('repairs.fields.company')} value={company} onChange={setCompany} />
    </Section>
  );

  // A new fault is saved with a red button; logging a finished repair or editing uses the normal one.
  const alarm = isNewReport && status !== 'FIXED';
  const saveButton = (
    <>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable
        style={[styles.button, alarm && styles.buttonAlarm, busy && styles.busy]}
        onPress={save}
        disabled={busy}
        accessibilityRole="button"
      >
        {busy ? (
          <Spinner color={colors.onPrimary} />
        ) : (
          <>
            <Icon name={alarm ? 'construct' : 'checkmark'} size={20} color={colors.onPrimary} />
            <Text style={styles.buttonText}>{alarm ? t('repairs.form.saveReport') : t('common.save')}</Text>
          </>
        )}
      </Pressable>
    </>
  );

  if (wide) {
    const side = (
      <View style={styles.sideCol}>
        <View style={styles.sideCard}>
          {appliance ? (
            <>
              <View style={styles.sideTop}>
                <View style={styles.sideIcon}>
                  <CategoryIcon category={appliance.category} size={24} color={colors.accent} />
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.sideName, dir]} numberOfLines={1}>
                    {appliance.name}
                  </Text>
                  <Text style={[styles.sideSub, dir]} numberOfLines={1}>
                    {[appliance.brand, appliance.model].filter(Boolean).join(' ') || t(`categories.${appliance.category}`)}
                  </Text>
                </View>
                <WarrantyBadge warrantyUntil={appliance.warrantyUntil} />
              </View>
              {repeatNote}
              {warrantyNote}
              <Text style={styles.sideLabel}>{t('repairs.form.pastRepairs')}</Text>
              {pastRepairs.length === 0 ? (
                <Text style={styles.muted}>{t('repairs.form.noPastRepairs')}</Text>
              ) : (
                pastRepairs.map((r) => (
                  <View key={r.id} style={styles.pastRow}>
                    <Icon name={REPAIR_STATUS_ICON[r.status]} size={14} color={tones[STATUS_TONE[r.status]].fg} />
                    <Text style={[styles.pastText, dir]} numberOfLines={1}>
                      {isolate(r.title)}
                      {r.technicianName ? ` · ${isolate(r.technicianName)}` : ''}
                    </Text>
                    <Text style={styles.pastCost}>{r.cost != null ? formatShekel(Number(r.cost)) : ''}</Text>
                  </View>
                ))
              )}
            </>
          ) : (
            <Text style={styles.muted}>{t('repairs.form.pickAppliance')}</Text>
          )}
        </View>
        {tips}
        {saveButton}
      </View>
    );
    return (
      <View style={styles.columns}>
        <View style={styles.formCol}>
          {step1}
          {step2}
          {step3}
        </View>
        {side}
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      {step1}
      {tips}
      {step2}
      {step3}
      {saveButton}
    </View>
  );
}

function Section({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <View style={styles.step}>
          <Text style={styles.stepText}>{number}</Text>
        </View>
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function Label({ text }: { text: string }) {
  const styles = useStyles();
  return <Text style={styles.label}>{text}</Text>;
}

/** A colored one-line message (warranty, fixed-recently). */
function Notice({
  tone,
  icon,
  text,
  action,
}: {
  tone: 'ok' | 'warn' | 'neutral';
  icon: IconName;
  text: string;
  action?: { label: string; onPress: () => void };
}) {
  const styles = useStyles();
  const colors = useColors();
  const { i18n } = useTranslation();
  const look = {
    ok: { bg: colors.okSoft, fg: colors.okText },
    warn: { bg: colors.warnSoft, fg: colors.warnText },
    neutral: { bg: colors.card2, fg: colors.text2 },
  }[tone];
  return (
    <View style={[styles.notice, { backgroundColor: look.bg }]}>
      <Icon name={icon} size={18} color={look.fg} />
      <Text style={[styles.noticeText, { color: look.fg }, textDir(isRTL(i18n.language))]}>{text}</Text>
      {action && (
        <Pressable style={[styles.noticeButton, { borderColor: look.fg }]} onPress={action.onPress} accessibilityRole="button">
          <Icon name="person" size={13} color={look.fg} />
          <Text style={[styles.noticeButtonText, { color: look.fg }]} numberOfLines={1}>
            {action.label}
          </Text>
        </Pressable>
      )}
    </View>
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
  ltr?: boolean;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={props.half ? styles.half : undefined}>
      <Label text={props.label} />
      <TextInput
        style={[styles.input, props.multiline && styles.multiline, props.ltr && styles.ltr]}
        value={props.value}
        onChangeText={props.onChange}
        placeholder={props.placeholder}
        placeholderTextColor={colors.text3}
        multiline={props.multiline}
        keyboardType={props.keyboard}
        accessibilityLabel={props.label}
      />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  loader: { marginTop: 32, alignItems: 'center' },
  stack: { gap: 14 },
  columns: { flexDirection: 'row', gap: 18, alignItems: 'flex-start' },
  formCol: { flex: 3, gap: 14 },
  sideCol: { flex: 2, gap: 12, ...(Platform.OS === 'web' ? { position: 'sticky' as 'relative', top: 12 } : {}) },
  flex: { flex: 1 },
  section: { backgroundColor: c.card, borderRadius: 18, padding: 16, gap: 10, borderWidth: 1, borderColor: c.line },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  step: { width: 24, height: 24, borderRadius: 12, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' },
  stepText: { color: c.onPrimary, fontSize: 13, fontWeight: '800' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: c.text, textAlign: 'auto' },
  label: { fontSize: 13, fontWeight: '600', color: c.textMid, marginBottom: 2, textAlign: 'auto' },
  muted: { fontSize: 13, color: c.text2, textAlign: 'auto' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  input: {
    borderWidth: 1,
    borderColor: c.line2,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: c.text,
    backgroundColor: c.card2,
    textAlign: 'auto',
  },
  ltr: { writingDirection: 'ltr', textAlign: 'left' },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 12 },
  noticeText: { flex: 1, fontSize: 13, fontWeight: '600', lineHeight: 19 },
  noticeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    maxWidth: 150,
  },
  noticeButtonText: { fontSize: 12, fontWeight: '700' },
  statusRow: { flexDirection: 'row', gap: 8 },
  statusTile: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.card2,
  },
  statusText: { fontSize: 13, fontWeight: '700', color: c.textMid },
  money: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: c.line2,
    borderRadius: 10,
    backgroundColor: c.card2,
    paddingHorizontal: 12,
    gap: 8,
  },
  moneySign: { fontSize: 17, fontWeight: '800', color: c.text2 },
  moneyInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 15,
    color: c.text,
    writingDirection: 'ltr',
    textAlign: 'left',
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' as 'solid' } : {}),
  },
  tips: { backgroundColor: c.warnSoft, borderRadius: 18, padding: 14, gap: 8, borderWidth: 1, borderColor: c.warnLine },
  tipsHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tipsTitle: { flex: 1, fontSize: 15, fontWeight: '800', color: c.warnText, textAlign: 'auto' },
  tipsToggle: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  tipsToggleText: { fontSize: 13, fontWeight: '700', color: c.accent },
  tipsProblem: { fontSize: 14, fontWeight: '700', color: c.text },
  tipRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  tipText: { flex: 1, fontSize: 13, color: c.textMid, lineHeight: 19 },
  callIf: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, backgroundColor: c.card, borderRadius: 10, padding: 8 },
  callIfText: { flex: 1, fontSize: 12.5, color: c.warnText, lineHeight: 18 },
  tipButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  outline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.accentLine,
    backgroundColor: c.card,
  },
  outlineText: { fontSize: 13, fontWeight: '700', color: c.accent },
  sideCard: { backgroundColor: c.card, borderRadius: 18, padding: 14, gap: 10, borderWidth: 1, borderColor: c.line },
  sideTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sideIcon: { width: 46, height: 46, borderRadius: 14, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  sideName: { fontSize: 16, fontWeight: '700', color: c.text },
  sideSub: { fontSize: 13, color: c.text2 },
  sideLabel: { fontSize: 13, fontWeight: '700', color: c.textMid, marginTop: 2, textAlign: 'auto' },
  pastRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pastText: { flex: 1, fontSize: 13, color: c.textMid },
  pastCost: { fontSize: 13, fontWeight: '700', color: c.text, writingDirection: 'ltr' },
  error: { color: c.danger, fontSize: 14, textAlign: 'auto' },
  button: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: c.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonAlarm: { backgroundColor: c.dangerSolid },
  busy: { opacity: 0.7 },
  buttonText: { color: c.onPrimary, fontSize: 16, fontWeight: '700' },
}));
