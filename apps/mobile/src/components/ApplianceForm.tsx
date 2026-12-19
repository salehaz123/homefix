import { useEffect, useState, type ReactNode } from 'react';
import { Platform, Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { isRTL } from '../i18n';
import { ApiError } from '../lib/api';
import {
  addYears,
  CATEGORIES,
  COMMON_BRANDS,
  guessCategory,
  listAppliances,
  roomsOf,
  scanLabel,
  type Appliance,
  type ApplianceInput,
  type Category,
} from '../lib/appliances';
import { roomIcon } from '../lib/rooms';
import { todayYmd } from '../lib/schedule';
import { templatesFor } from '../lib/templates';
import { isRealDate, toDateInput } from '../lib/warranty';
import { makeStyles, textDir, useColors } from '../theme';
import DateField from './DateField';
import { CategoryIcon, Icon, taskThing, ThingIcon } from './Icon';
import WarrantyBadge from './WarrantyBadge';
import { Chip, Spinner } from './ui';

type Props = {
  initial?: Appliance; // given when editing
  onSubmit: (data: ApplianceInput) => Promise<void>;
};

type Field = 'brand' | 'model' | 'serialNumber' | 'category' | 'name';
type ScanState = { kind: 'idle' } | { kind: 'busy' } | { kind: 'done'; filled: Field[] } | { kind: 'error'; message: string };

const WARRANTY_YEARS = [1, 2, 3, 5];

/**
 * The add / edit appliance form, in three short steps, with:
 * a "photograph the label" button (the AI fills brand, model and serial number),
 * rooms and brands as quick picks, warranty end worked out from the purchase date,
 * and (on a computer) a live preview of the appliance card.
 */
export default function ApplianceForm({ initial, onSubmit }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const { token } = useAuth();
  const { width } = useWindowDimensions();
  const wide = width >= 1000;
  const dir = textDir(isRTL(i18n.language));

  const [category, setCategory] = useState<Category>(initial?.category ?? 'OTHER');
  const [name, setName] = useState(initial?.name ?? '');
  const [brand, setBrand] = useState(initial?.brand ?? '');
  const [model, setModel] = useState(initial?.model ?? '');
  const [serialNumber, setSerialNumber] = useState(initial?.serialNumber ?? '');
  const [room, setRoom] = useState(initial?.room ?? '');
  const [purchaseDate, setPurchaseDate] = useState(toDateInput(initial?.purchaseDate ?? null));
  const [warrantyUntil, setWarrantyUntil] = useState(toDateInput(initial?.warrantyUntil ?? null));
  const [notes, setNotes] = useState(initial?.notes ?? '');

  const [rooms, setRooms] = useState<string[]>([]);
  const [newRoom, setNewRoom] = useState(false);
  const [warrantyYears, setWarrantyYears] = useState<number | null>(null);
  const [scan, setScan] = useState<ScanState>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // The rooms this home already has, offered as quick picks.
  useEffect(() => {
    listAppliances(token!)
      .then((list) => setRooms(roomsOf(list)))
      .catch(() => {});
  }, [token]);
  const roomIsKnown = rooms.some((r) => r.toLowerCase() === room.trim().toLowerCase());

  // While adding, the type follows the name ("ثلاجة" picks Fridge) until the user picks one.
  const [picked, setPicked] = useState(Boolean(initial));
  function changeName(value: string) {
    setName(value);
    if (!picked) setCategory(guessCategory(value) ?? 'OTHER');
  }

  function pickWarranty(years: number) {
    const from = purchaseDate && isRealDate(purchaseDate) ? purchaseDate : todayYmd();
    setWarrantyYears(years);
    setWarrantyUntil(addYears(from, years));
  }
  // Changing the purchase date moves a quick-picked warranty with it.
  function changePurchase(value: string) {
    setPurchaseDate(value);
    if (warrantyYears && value && isRealDate(value)) setWarrantyUntil(addYears(value, warrantyYears));
  }

  async function scanPhoto(fromCamera: boolean) {
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
    if (fromCamera) {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setScan({ kind: 'error', message: t('assistant.errors.camera') });
        return;
      }
    }
    const result = fromCamera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled || !result.assets[0]) return;

    setScan({ kind: 'busy' });
    try {
      const label = await scanLabel(token!, result.assets[0], i18n.language);
      if (!label.found) {
        setScan({ kind: 'error', message: t('appliances.form.scanNotFound') });
        return;
      }
      const filled: Field[] = [];
      if (label.brand) {
        setBrand(label.brand);
        filled.push('brand');
      }
      if (label.model) {
        setModel(label.model);
        filled.push('model');
      }
      if (label.serialNumber) {
        setSerialNumber(label.serialNumber);
        filled.push('serialNumber');
      }
      if (label.category !== 'OTHER') {
        setCategory(label.category);
        setPicked(true);
        filled.push('category');
      }
      if (!name.trim() && label.name) {
        setName(label.name);
        filled.push('name');
      }
      setScan({ kind: 'done', filled });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'SERVER_ERROR';
      setScan({ kind: 'error', message: t(`appliances.form.scanErrors.${code}`, { defaultValue: t('appliances.form.scanErrors.AI_ERROR') }) });
    }
  }

  function validate(): string {
    if (!name.trim()) return t('appliances.errors.NAME_REQUIRED');
    if ((purchaseDate && !isRealDate(purchaseDate)) || (warrantyUntil && !isRealDate(warrantyUntil))) {
      return t('appliances.errors.DATE_INVALID');
    }
    if (purchaseDate && warrantyUntil && warrantyUntil < purchaseDate) {
      return t('appliances.errors.WARRANTY_BEFORE_PURCHASE');
    }
    return '';
  }

  async function save() {
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setBusy(true);
    try {
      await onSubmit({
        category,
        name: name.trim(),
        brand: brand.trim(),
        model: model.trim(),
        serialNumber: serialNumber.trim(),
        room: room.trim().replace(/\s+/g, ' '),
        purchaseDate: purchaseDate || null,
        warrantyUntil: warrantyUntil || null,
        notes,
      });
    } catch {
      setError(t('auth.errors.SERVER_ERROR'));
      setBusy(false);
    }
  }

  const filled = scan.kind === 'done' ? scan.filled : [];
  const isFilled = (f: Field) => filled.includes(f);

  const scanCard = (
    <View style={styles.scan}>
      <View style={styles.scanTop}>
        <View style={styles.scanIcon}>
          <Icon name="scan" size={24} color={colors.onPrimary} />
        </View>
        <View style={styles.scanText}>
          <Text style={styles.scanTitle}>{t('appliances.form.scanTitle')}</Text>
          <Text style={styles.scanSub}>{t('appliances.form.scanSub')}</Text>
        </View>
      </View>
      <View style={styles.scanButtons}>
        {Platform.OS !== 'web' && (
          <Pressable style={styles.scanButton} onPress={() => scanPhoto(true)} disabled={scan.kind === 'busy'} accessibilityRole="button">
            <Icon name="camera-outline" size={18} color={colors.accent} />
            <Text style={styles.scanButtonText}>{t('appliances.form.scanCamera')}</Text>
          </Pressable>
        )}
        <Pressable style={styles.scanButton} onPress={() => scanPhoto(false)} disabled={scan.kind === 'busy'} accessibilityRole="button">
          <Icon name="image-outline" size={18} color={colors.accent} />
          <Text style={styles.scanButtonText}>
            {Platform.OS === 'web' ? t('appliances.form.scanUpload') : t('appliances.form.scanGallery')}
          </Text>
        </Pressable>
      </View>
      {scan.kind === 'busy' && (
        <View style={styles.scanStatus}>
          <Spinner />
          <Text style={styles.scanStatusText}>{t('appliances.form.scanBusy')}</Text>
        </View>
      )}
      {scan.kind === 'done' && (
        <View style={[styles.scanStatus, styles.scanOk]}>
          <Icon name="checkmark-circle" size={18} color={colors.ok} />
          <Text style={[styles.scanStatusText, { color: colors.okText }]}>
            {scan.filled.length
              ? t('appliances.form.scanDone', { fields: scan.filled.map((f) => t(`appliances.form.filled.${f}`)).join(t('appliances.form.listJoin')) })
              : t('appliances.form.scanNothingNew')}
          </Text>
        </View>
      )}
      {scan.kind === 'error' && (
        <View style={[styles.scanStatus, styles.scanBad]}>
          <Icon name="alert-circle" size={18} color={colors.warn} />
          <Text style={[styles.scanStatusText, { color: colors.warnText }]}>{scan.message}</Text>
        </View>
      )}
    </View>
  );

  const basics = (
    <Section number={1} title={t('appliances.form.basics')}>
      <Field label={t('appliances.fields.name')} value={name} onChange={changeName} placeholder={t('appliances.placeholders.name')} ai={isFilled('name')} />

      <Label text={t('appliances.fields.category')} ai={isFilled('category')} />
      <View style={styles.tiles} accessibilityRole="radiogroup">
        {CATEGORIES.map((c) => {
          const active = c === category;
          return (
            <Pressable
              key={c}
              onPress={() => {
                setCategory(c);
                setPicked(true);
              }}
              style={[styles.tile, active && styles.tileActive]}
              accessibilityRole="radio"
              accessibilityState={{ selected: active, checked: active }}
              aria-checked={active}
              accessibilityLabel={t(`categories.${c}`)}
            >
              <CategoryIcon category={c} size={24} color={active ? colors.onPrimary : colors.accent} />
              <Text style={[styles.tileText, active && styles.tileTextActive]} numberOfLines={2}>
                {t(`categories.${c}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Label text={t('appliances.fields.room')} />
      <View style={styles.chips}>
        {rooms.map((r) => (
          <Chip
            key={r}
            label={r}
            thing={roomIcon(r)}
            active={!newRoom && room.trim().toLowerCase() === r.toLowerCase()}
            onPress={() => {
              setNewRoom(false);
              setRoom(room.trim().toLowerCase() === r.toLowerCase() ? '' : r);
            }}
          />
        ))}
        <Chip
          label={t('appliances.form.newRoom')}
          icon="add"
          active={newRoom || (Boolean(room.trim()) && !roomIsKnown)}
          onPress={() => {
            setNewRoom(true);
            if (roomIsKnown) setRoom('');
          }}
        />
      </View>
      {(newRoom || rooms.length === 0 || (Boolean(room.trim()) && !roomIsKnown)) && (
        <TextInput
          style={styles.input}
          value={room}
          onChangeText={setRoom}
          placeholder={t('appliances.form.roomPlaceholder')}
          placeholderTextColor={colors.text3}
          accessibilityLabel={t('appliances.fields.room')}
          autoFocus={newRoom}
        />
      )}
    </Section>
  );

  const details = (
    <Section number={2} title={t('appliances.form.details')}>
      <Label text={t('appliances.fields.brand')} ai={isFilled('brand')} />
      <View style={styles.chips}>
        {COMMON_BRANDS.map((b) => (
          <Chip key={b} label={b} active={brand.trim().toLowerCase() === b.toLowerCase()} onPress={() => setBrand(brand === b ? '' : b)} />
        ))}
      </View>
      <TextInput
        style={[styles.input, isFilled('brand') && styles.inputAi]}
        value={brand}
        onChangeText={setBrand}
        placeholder={t('appliances.form.brandPlaceholder')}
        placeholderTextColor={colors.text3}
        accessibilityLabel={t('appliances.fields.brand')}
      />
      <View style={styles.row}>
        <Field label={t('appliances.fields.model')} value={model} onChange={setModel} half ai={isFilled('model')} ltr />
        <Field label={t('appliances.fields.serialNumber')} value={serialNumber} onChange={setSerialNumber} half ai={isFilled('serialNumber')} ltr />
      </View>
    </Section>
  );

  const warranty = (
    <Section number={3} title={t('appliances.form.purchase')}>
      <DateField label={t('appliances.fields.purchaseDate')} value={purchaseDate} onChange={changePurchase} />
      <Label text={t('appliances.form.warrantyLength')} />
      <View style={styles.chips}>
        {WARRANTY_YEARS.map((y) => (
          <Chip key={y} label={t(`appliances.form.yearsN.${y}`)} active={warrantyYears === y} onPress={() => pickWarranty(y)} />
        ))}
      </View>
      <DateField
        label={t('appliances.fields.warrantyUntil')}
        value={warrantyUntil}
        onChange={(v) => {
          setWarrantyYears(null);
          setWarrantyUntil(v);
        }}
      />
      {!purchaseDate && warrantyYears ? <Text style={styles.hint}>{t('appliances.form.warrantyFromToday')}</Text> : null}
      <Field label={t('appliances.fields.notes')} value={notes} onChange={setNotes} multiline />
    </Section>
  );

  const saveButton = (
    <>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable style={[styles.button, busy && styles.busy]} onPress={save} disabled={busy} accessibilityRole="button">
        {busy ? (
          <Spinner color={colors.onPrimary} />
        ) : (
          <>
            <Icon name="checkmark" size={20} color={colors.onPrimary} />
            <Text style={styles.buttonText}>{initial ? t('common.save') : t('appliances.form.saveNew')}</Text>
          </>
        )}
      </Pressable>
    </>
  );

  const suggestions = initial ? [] : templatesFor(category).slice(0, 3);

  const preview = (
    <View style={styles.previewCol}>
      <View style={styles.previewLabel}>
        <Icon name="eye-outline" size={16} color={colors.text2} />
        <Text style={styles.previewLabelText}>{t('appliances.form.preview')}</Text>
      </View>
      <View style={styles.previewCard}>
        <View style={styles.previewIcon}>
          <CategoryIcon category={category} size={26} color={colors.accent} />
        </View>
        <View style={styles.previewText}>
          <Text style={[styles.previewName, dir]} numberOfLines={1}>
            {name.trim() || t('appliances.form.previewName')}
          </Text>
          <Text style={[styles.previewSub, dir]} numberOfLines={1}>
            {[brand.trim(), model.trim()].filter(Boolean).join(' ') || t(`categories.${category}`)}
          </Text>
          <View style={styles.previewMeta}>
            {room.trim() ? (
              <View style={styles.previewRoom}>
                <Icon name="location-outline" size={12} color={colors.text2} />
                <Text style={[styles.previewSub, dir]} numberOfLines={1}>
                  {room.trim()}
                </Text>
              </View>
            ) : null}
            <WarrantyBadge warrantyUntil={warrantyUntil && isRealDate(warrantyUntil) ? warrantyUntil : null} />
          </View>
        </View>
      </View>
      {suggestions.length > 0 && (
        <View style={styles.suggest}>
          <View style={styles.suggestHead}>
            <Icon name="sparkles-outline" size={16} color={colors.accent} />
            <Text style={styles.suggestTitle}>{t('appliances.form.afterSave')}</Text>
          </View>
          {suggestions.map((tpl) => (
            <View key={tpl.key} style={styles.suggestRow}>
              <ThingIcon name={taskThing({ templateKey: tpl.key, appliance: null })} size={16} color={colors.ok} />
              <Text style={styles.suggestText}>
                {t(`templates.${tpl.key}.title`)} · {t('maintenance.every', { days: tpl.intervalDays })}
              </Text>
            </View>
          ))}
        </View>
      )}
      {saveButton}
    </View>
  );

  if (wide) {
    return (
      <View style={styles.columns}>
        <View style={styles.formCol}>
          {scanCard}
          {basics}
          {details}
          {warranty}
        </View>
        {preview}
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      {scanCard}
      {basics}
      {details}
      {warranty}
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

/** A field label; `ai` adds a small sparkle when the label photo filled this field. */
function Label({ text, ai = false }: { text: string; ai?: boolean }) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  return (
    <View style={styles.labelRow}>
      <Text style={styles.label}>{text}</Text>
      {ai && (
        <View style={styles.aiTag}>
          <Icon name="sparkles" size={11} color={colors.accent} />
          <Text style={styles.aiTagText}>{t('appliances.form.fromPhoto')}</Text>
        </View>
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
  ai?: boolean;
  /** Model and serial numbers are Latin letters and digits: keep them left-to-right. */
  ltr?: boolean;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={props.half ? styles.half : undefined}>
      <Label text={props.label} ai={props.ai} />
      <TextInput
        style={[styles.input, props.multiline && styles.multiline, props.ai && styles.inputAi, props.ltr && styles.ltr]}
        value={props.value}
        onChangeText={props.onChange}
        placeholder={props.placeholder}
        placeholderTextColor={colors.text3}
        multiline={props.multiline}
        accessibilityLabel={props.label}
        autoCapitalize={props.ltr ? 'characters' : 'sentences'}
      />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  stack: { gap: 14 },
  columns: { flexDirection: 'row', gap: 18, alignItems: 'flex-start' },
  formCol: { flex: 3, gap: 14 },
  previewCol: { flex: 2, gap: 12, ...(Platform.OS === 'web' ? { position: 'sticky' as 'relative', top: 12 } : {}) },
  scan: { backgroundColor: c.accentSoft, borderWidth: 1, borderColor: c.accentLine, borderRadius: 18, padding: 14, gap: 12 },
  scanTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  scanIcon: { width: 46, height: 46, borderRadius: 14, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' },
  scanText: { flex: 1, gap: 2 },
  scanTitle: { fontSize: 16, fontWeight: '800', color: c.accent, textAlign: 'auto' },
  scanSub: { fontSize: 13, color: c.textMid, textAlign: 'auto' },
  scanButtons: { flexDirection: 'row', gap: 8 },
  scanButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.accentLine,
    backgroundColor: c.card,
  },
  scanButtonText: { fontSize: 14, fontWeight: '700', color: c.accent },
  scanStatus: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 12, backgroundColor: c.card },
  scanOk: { backgroundColor: c.okSoft },
  scanBad: { backgroundColor: c.warnSoft },
  scanStatusText: { flex: 1, fontSize: 13, color: c.textMid, textAlign: 'auto' },
  section: { backgroundColor: c.card, borderRadius: 18, padding: 16, gap: 10, borderWidth: 1, borderColor: c.line },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  step: { width: 24, height: 24, borderRadius: 12, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' },
  stepText: { color: c.onPrimary, fontSize: 13, fontWeight: '800' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: c.text, textAlign: 'auto' },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  label: { fontSize: 13, fontWeight: '600', color: c.textMid, textAlign: 'auto' },
  aiTag: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: c.accentSoft, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 },
  aiTagText: { fontSize: 11, fontWeight: '700', color: c.accent },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  tile: {
    width: '23.5%',
    minHeight: 70,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.card2,
  },
  tileActive: { backgroundColor: c.primary, borderColor: c.primary },
  tileText: { fontSize: 11.5, color: c.textMid, textAlign: 'center', fontWeight: '600' },
  tileTextActive: { color: c.onPrimary },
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
  inputAi: { borderColor: c.accentLine, backgroundColor: c.accentSoft },
  ltr: { writingDirection: 'ltr', textAlign: 'left' },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  hint: { fontSize: 12, color: c.text2, textAlign: 'auto' },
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
  busy: { opacity: 0.7 },
  buttonText: { color: c.onPrimary, fontSize: 16, fontWeight: '700' },
  previewLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  previewLabelText: { fontSize: 13, fontWeight: '600', color: c.text2, textAlign: 'auto' },
  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
  },
  previewIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  previewText: { flex: 1, gap: 3 },
  previewName: { fontSize: 16, fontWeight: '700', color: c.text },
  previewSub: { fontSize: 13, color: c.text2 },
  previewMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 2 },
  previewRoom: { flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: 140 },
  suggest: { backgroundColor: c.card2, borderRadius: 16, padding: 12, gap: 8, borderWidth: 1, borderColor: c.line },
  suggestHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  suggestTitle: { fontSize: 14, fontWeight: '700', color: c.text, textAlign: 'auto' },
  suggestRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  suggestText: { flex: 1, fontSize: 13, color: c.textMid, textAlign: 'auto' },
}));
