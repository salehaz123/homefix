import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { CATEGORIES, guessCategory, type Appliance, type ApplianceInput, type Category } from '../lib/appliances';
import { isRealDate, toDateInput } from '../lib/warranty';
import DateField from './DateField';
import { CategoryIcon } from './Icon';
import { makeStyles, useColors } from '../theme';

type Props = {
  initial?: Appliance; // given when editing
  onSubmit: (data: ApplianceInput) => Promise<void>;
};

/** The add/edit appliance form. The page decides what happens on save. */
export default function ApplianceForm({ initial, onSubmit }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();

  const [category, setCategory] = useState<Category>(initial?.category ?? 'OTHER');
  const [name, setName] = useState(initial?.name ?? '');
  const [brand, setBrand] = useState(initial?.brand ?? '');
  const [model, setModel] = useState(initial?.model ?? '');
  const [serialNumber, setSerialNumber] = useState(initial?.serialNumber ?? '');
  const [room, setRoom] = useState(initial?.room ?? '');
  const [purchaseDate, setPurchaseDate] = useState(toDateInput(initial?.purchaseDate ?? null));
  const [warrantyUntil, setWarrantyUntil] = useState(toDateInput(initial?.warrantyUntil ?? null));
  const [notes, setNotes] = useState(initial?.notes ?? '');

  // While adding, the type follows the name ("ثلاجة" picks Fridge) until the user picks one.
  const [picked, setPicked] = useState(Boolean(initial));
  function changeName(value: string) {
    setName(value);
    if (!picked) setCategory(guessCategory(value) ?? 'OTHER');
  }

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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
        brand,
        model,
        serialNumber,
        room,
        purchaseDate: purchaseDate || null,
        warrantyUntil: warrantyUntil || null,
        notes,
      });
    } catch {
      setError(t('auth.errors.SERVER_ERROR'));
      setBusy(false);
    }
  }

  return (
    <View style={styles.card}>
      <Field label={t('appliances.fields.name')} value={name} onChange={changeName} placeholder={t('appliances.placeholders.name')} />

      <Text style={styles.label}>{t('appliances.fields.category')}</Text>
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
              <CategoryIcon category={c} size={26} color={active ? colors.onPrimary : colors.accent} />
              <Text style={[styles.tileText, active && styles.tileTextActive]} numberOfLines={2}>
                {t(`categories.${c}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.row}>
        <Field label={t('appliances.fields.brand')} value={brand} onChange={setBrand} half />
        <Field label={t('appliances.fields.model')} value={model} onChange={setModel} half />
      </View>
      <View style={styles.row}>
        <Field label={t('appliances.fields.room')} value={room} onChange={setRoom} half />
        <Field label={t('appliances.fields.serialNumber')} value={serialNumber} onChange={setSerialNumber} half />
      </View>
      <View style={styles.row}>
        <DateField label={t('appliances.fields.purchaseDate')} value={purchaseDate} onChange={setPurchaseDate} />
        <DateField label={t('appliances.fields.warrantyUntil')} value={warrantyUntil} onChange={setWarrantyUntil} />
      </View>
      <Field label={t('appliances.fields.notes')} value={notes} onChange={setNotes} multiline />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable style={[styles.button, busy && styles.busy]} onPress={save} disabled={busy} accessibilityRole="button">
        {busy ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.buttonText}>{t('common.save')}</Text>}
      </Pressable>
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
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={props.half ? styles.half : undefined}>
      <Text style={styles.label}>{props.label}</Text>
      <TextInput
        style={[styles.input, props.multiline && styles.multiline]}
        value={props.value}
        onChangeText={props.onChange}
        placeholder={props.placeholder}
        placeholderTextColor={colors.text3}
        multiline={props.multiline}
        accessibilityLabel={props.label}
      />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  card: { backgroundColor: c.card, borderRadius: 16, padding: 20, gap: 14, borderWidth: 1, borderColor: c.line },
  label: { fontSize: 13, fontWeight: '600', color: c.textMid, marginBottom: 4, textAlign: 'auto' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  tile: {
    width: '23.5%',
    minHeight: 76,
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
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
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
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  error: { color: c.danger, fontSize: 14, textAlign: 'auto' },
  button: { backgroundColor: c.primary, borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  busy: { opacity: 0.7 },
  buttonText: { color: c.onPrimary, fontSize: 16, fontWeight: '600' },
}));
