import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { formatShekel, listRepairs, totalCost, type Repair } from '../lib/repairs';
import RepairCard from './RepairCard';

const ltr = (s: string) => `⁦${s}⁩`;

/** On an appliance page: its repair history and how much the repairs cost in total. */
export default function RepairsSection({ applianceId }: { applianceId: string }) {
  const { t } = useTranslation();
  const { token } = useAuth();
  const [repairs, setRepairs] = useState<Repair[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      listRepairs(token!, applianceId)
        .then(setRepairs)
        .catch(() => setRepairs([]));
    }, [token, applianceId]),
  );

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>🛠️ {t('repairs.sectionTitle')}</Text>
        {repairs && repairs.length > 0 && (
          <Text style={styles.total}>{t('repairs.totalSpent', { amount: ltr(formatShekel(totalCost(repairs))) })}</Text>
        )}
      </View>

      {!repairs ? (
        <ActivityIndicator color="#1E40AF" />
      ) : repairs.length === 0 ? (
        <Text style={styles.muted}>{t('repairs.noneForAppliance')}</Text>
      ) : (
        repairs.map((r) => <RepairCard key={r.id} repair={r} showAppliance={false} />)
      )}

      <Pressable
        style={styles.add}
        onPress={() => router.push({ pathname: '/repairs/new', params: { applianceId } })}
        accessibilityRole="button"
      >
        <Text style={styles.addText}>+ {t('repairs.report')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, gap: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 17, fontWeight: '700', color: '#0F172A', textAlign: 'auto' },
  total: { fontSize: 13, fontWeight: '600', color: '#475569' },
  muted: { fontSize: 13, color: '#64748B', textAlign: 'auto' },
  add: { borderWidth: 1, borderColor: '#B91C1C', borderStyle: 'dashed', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  addText: { color: '#B91C1C', fontWeight: '600', fontSize: 15 },
});
