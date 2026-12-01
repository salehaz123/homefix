import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { CATEGORIES, CATEGORY_ICONS, type Appliance, type ApplianceInput, type Category } from '../lib/appliances';
import { isRealDate, toDateInput } from '../lib/warranty';
import DateField from './DateField';

type Props = {
  initial?: Appliance; // given when editing
  onSubmit: (data: ApplianceInput) => Promise<void>;
};

/** The add/edit appliance form. The page decides what happens on save. */
export default function ApplianceForm({ initial, onSubmit }: Props) {
  const { t } = useTranslation();

  const [category, setCategory] = useState<Category>(initial?.category ?? 'AIR_CONDITIONER');
  const [name, setName] = useState(initial?.name ?? '');
  const [brand, setBrand] = useState(initial?.brand ?? '');
  const [model, setModel] = useState(initial?.model ?? '');
  const [serialNumber, setSerialNumber] = useState(initial?.serialNumber ?? '');
  const [room, setRoom] = useState(initial?.room ?? '');
  const [purchaseDate, setPurchaseDate] = useState(toDateInput(initial?.purchaseDate ?? null));
  const [warrantyUntil, setWarrantyUntil] = useState(toDateInput(initial?.warrantyUntil ?? null));
  const [notes, setNotes] = useState(initial?.notes ?? '');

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
      <Text style={styles.label}>{t('appliances.fields.category')}</Text>
      <View style={styles.chips}>
        {CATEGORIES.map((c) => {
          const active = c === category;
          return (
            <Pressable
              key={c}
              onPress={() => setCategory(c)}
              style={[styles.chip, active && styles.chipActive]}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {CATEGORY_ICONS[c]} {t(`categories.${c}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Field label={t('appliances.fields.name')} value={name} onChange={setName} placeholder={t('appliances.placeholders.name')} />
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
        {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>{t('common.save')}</Text>}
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
        accessibilityLabel={props.label}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, gap: 14, borderWidth: 1, borderColor: '#E2E8F0' },
  label: { fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 4, textAlign: 'auto' },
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
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  error: { color: '#B91C1C', fontSize: 14, textAlign: 'auto' },
  button: { backgroundColor: '#1E40AF', borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  busy: { opacity: 0.7 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
