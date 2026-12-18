import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../auth/AuthContext';
import Screen from '../../components/Screen';
import ScreenHeader from '../../components/ScreenHeader';
import WarrantyBadge from '../../components/WarrantyBadge';
import { CATEGORY_ICONS, listAppliances, type Appliance, type Category } from '../../lib/appliances';
import { warrantySortKey } from '../../lib/warranty';

/** "My Appliances": search, filter by type, ending-soon warranties first. */
export default function AppliancesPage() {
  const { t } = useTranslation();
  const { token } = useAuth();

  const [appliances, setAppliances] = useState<Appliance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<Category | null>(null);

  const load = useCallback(() => {
    setError(false);
    listAppliances(token!)
      .then(setAppliances)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [token]);

  // Reload whenever the page is shown again (after adding / editing / deleting).
  useFocusEffect(load);

  // Only show filter chips for types the user actually has.
  const usedCategories = useMemo(() => [...new Set(appliances.map((a) => a.category))], [appliances]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appliances
      .filter((a) => !category || a.category === category)
      .filter((a) => !q || [a.name, a.brand, a.model, a.room].some((v) => v?.toLowerCase().includes(q)))
      .sort((a, b) => warrantySortKey(a.warrantyUntil) - warrantySortKey(b.warrantyUntil));
  }, [appliances, search, category]);

  const addButton = (
    <Pressable style={styles.addButton} onPress={() => router.push('/appliances/new')} accessibilityRole="button">
      <Text style={styles.addText}>+ {t('appliances.add')}</Text>
    </Pressable>
  );

  return (
    <Screen>
      <ScreenHeader title={t('tabs.appliances')} right={addButton} root />

      {loading ? (
        <ActivityIndicator size="large" color="#1E40AF" style={styles.loader} />
      ) : error ? (
        <Pressable onPress={load} accessibilityRole="button">
          <Text style={styles.error}>{t('appliances.loadError')}</Text>
        </Pressable>
      ) : appliances.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>🏠</Text>
          <Text style={styles.emptyText}>{t('appliances.empty')}</Text>
        </View>
      ) : (
        <View style={styles.list}>
          <TextInput
            style={styles.search}
            placeholder={`🔍 ${t('appliances.search')}`}
            placeholderTextColor="#94A3B8"
            value={search}
            onChangeText={setSearch}
            accessibilityLabel={t('appliances.search')}
          />

          {usedCategories.length > 1 && (
            <View style={styles.chips}>
              <FilterChip label={t('appliances.filterAll')} active={!category} onPress={() => setCategory(null)} />
              {usedCategories.map((c) => (
                <FilterChip
                  key={c}
                  label={`${CATEGORY_ICONS[c]} ${t(`categories.${c}`)}`}
                  active={category === c}
                  onPress={() => setCategory(c)}
                />
              ))}
            </View>
          )}

          {visible.length === 0 && <Text style={styles.emptyText}>{t('appliances.noResults')}</Text>}

          {visible.map((a) => (
            <Pressable
              key={a.id}
              style={styles.card}
              onPress={() => router.push({ pathname: '/appliances/[id]', params: { id: a.id } })}
              accessibilityRole="button"
            >
              <Text style={styles.icon}>{CATEGORY_ICONS[a.category]}</Text>
              <View style={styles.info}>
                <Text style={styles.name}>{a.name}</Text>
                <Text style={styles.details}>
                  {[t(`categories.${a.category}`), [a.brand, a.model].filter(Boolean).join(' '), a.room]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
                <WarrantyBadge warrantyUntil={a.warrantyUntil} />
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}

function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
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
  loader: { marginTop: 32 },
  addButton: { backgroundColor: '#1E40AF', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  addText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
  error: { color: '#B91C1C', textAlign: 'center', marginTop: 24 },
  empty: { alignItems: 'center', marginTop: 32, gap: 8 },
  emptyIcon: { fontSize: 40 },
  emptyText: { color: '#475569', fontSize: 15, textAlign: 'center' },
  list: { gap: 12 },
  search: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: '#FFFFFF',
    textAlign: 'auto',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#FFFFFF' },
  chipActive: { backgroundColor: '#1E40AF', borderColor: '#1E40AF' },
  chipText: { fontSize: 13, color: '#334155' },
  chipTextActive: { color: '#FFFFFF', fontWeight: '600' },
  card: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  icon: { fontSize: 28 },
  info: { flex: 1, gap: 4 },
  name: { fontSize: 16, fontWeight: '600', color: '#0F172A', textAlign: 'auto' },
  details: { fontSize: 13, color: '#64748B', textAlign: 'auto' },
});
