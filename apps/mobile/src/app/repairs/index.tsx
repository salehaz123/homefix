import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../auth/AuthContext';
import RepairCard from '../../components/RepairCard';
import Screen from '../../components/Screen';
import ScreenHeader from '../../components/ScreenHeader';
import { costInYear, formatShekel, listRepairs, totalCost, type Repair } from '../../lib/repairs';

const FILTERS = ['ALL', 'NOT_FIXED', 'FIXED'] as const;
type Filter = (typeof FILTERS)[number];

const ltr = (s: string) => `⁦${s}⁩`;

/** Repair log: every fault in the home, what it cost, filter by open / fixed. */
export default function RepairsPage() {
  const { t } = useTranslation();
  const { token } = useAuth();
  const [repairs, setRepairs] = useState<Repair[] | null>(null);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState<Filter>('ALL');

  const load = useCallback(() => {
    setError(false);
    listRepairs(token!)
      .then(setRepairs)
      .catch(() => setError(true));
  }, [token]);

  useFocusEffect(load);

  const visible = useMemo(
    () =>
      (repairs ?? []).filter((r) =>
        filter === 'ALL' ? true : filter === 'FIXED' ? r.status === 'FIXED' : r.status !== 'FIXED',
      ),
    [repairs, filter],
  );

  const open = (repairs ?? []).filter((r) => r.status !== 'FIXED').length;
  const year = new Date().getFullYear();

  const addButton = (
    <Pressable style={styles.addButton} onPress={() => router.push('/repairs/new')} accessibilityRole="button">
      <Text style={styles.addText}>+ {t('repairs.reportShort')}</Text>
    </Pressable>
  );

  return (
    <Screen>
      <ScreenHeader title={t('repairs.sectionTitle')} right={addButton} root />

      {error ? (
        <Pressable onPress={load} accessibilityRole="button">
          <Text style={styles.error}>{t('appliances.loadError')}</Text>
        </Pressable>
      ) : !repairs ? (
        <ActivityIndicator size="large" color="#1E40AF" style={styles.loader} />
      ) : repairs.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>🛠️</Text>
          <Text style={styles.emptyText}>{t('repairs.empty')}</Text>
        </View>
      ) : (
        <View style={styles.list}>
          <View style={styles.stats}>
            <Stat value={String(open)} label={t('repairs.openCount')} color="#B91C1C" />
            <Stat value={ltr(formatShekel(costInYear(repairs, year)))} label={t('repairs.spentThisYear', { year })} color="#1E40AF" />
            <Stat value={ltr(formatShekel(totalCost(repairs)))} label={t('repairs.spentTotal')} color="#0F172A" />
          </View>

          <View style={styles.chips}>
            {FILTERS.map((f) => (
              <Pressable
                key={f}
                onPress={() => setFilter(f)}
                style={[styles.chip, filter === f && styles.chipActive]}
                accessibilityRole="radio"
                accessibilityState={{ selected: filter === f }}
              >
                <Text style={[styles.chipText, filter === f && styles.chipTextActive]}>{t(`repairs.filters.${f}`)}</Text>
              </Pressable>
            ))}
          </View>

          {visible.length === 0 && <Text style={styles.emptyText}>{t('appliances.noResults')}</Text>}
          {visible.map((r) => (
            <RepairCard key={r.id} repair={r} />
          ))}
        </View>
      )}
    </Screen>
  );
}

function Stat({ value, label, color }: { value: string; label: string; color: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: 32 },
  addButton: { backgroundColor: '#B91C1C', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  addText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
  error: { color: '#B91C1C', textAlign: 'center', marginTop: 24 },
  empty: { alignItems: 'center', marginTop: 32, gap: 8 },
  emptyIcon: { fontSize: 40 },
  emptyText: { color: '#475569', fontSize: 15, textAlign: 'center' },
  list: { gap: 12 },
  stats: { flexDirection: 'row', gap: 10 },
  stat: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  statValue: { fontSize: 18, fontWeight: '700' },
  statLabel: { fontSize: 12, color: '#64748B', textAlign: 'center', marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: '#FFFFFF' },
  chipActive: { backgroundColor: '#1E40AF', borderColor: '#1E40AF' },
  chipText: { fontSize: 13, color: '#334155' },
  chipTextActive: { color: '#FFFFFF', fontWeight: '600' },
});
