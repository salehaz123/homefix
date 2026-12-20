import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { formatShekel, listRepairs, totalCost, type Repair } from '../lib/repairs';
import RepairCard from './RepairCard';
import { makeStyles, useColors } from '../theme';
import { IconLabel } from './ui';

const ltr = (s: string) => `⁦${s}⁩`;

/** On an appliance page: its repair history and how much the repairs cost in total. */
export default function RepairsSection({ applianceId, readOnly = false }: { applianceId: string; readOnly?: boolean }) {
  const styles = useStyles();
  const colors = useColors();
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
        <IconLabel icon="construct-outline" style={styles.title} text={t('repairs.sectionTitle')} />
        {repairs && repairs.length > 0 && (
          <Text style={styles.total}>{t('repairs.totalSpent', { amount: ltr(formatShekel(totalCost(repairs))) })}</Text>
        )}
      </View>

      {!repairs ? (
        <ActivityIndicator color={colors.accent} />
      ) : repairs.length === 0 ? (
        <Text style={styles.muted}>{t('repairs.noneForAppliance')}</Text>
      ) : (
        repairs.map((r) => <RepairCard key={r.id} repair={r} showAppliance={false} />)
      )}

      {!readOnly && (
        <Pressable
          style={styles.add}
          onPress={() => router.push({ pathname: '/repairs/new', params: { applianceId } })}
          accessibilityRole="button"
        >
          <Text style={styles.addText}>+ {t('repairs.report')}</Text>
        </Pressable>
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  card: { backgroundColor: c.card, borderRadius: 16, padding: 20, gap: 12, borderWidth: 1, borderColor: c.line },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 17, fontWeight: '700', color: c.text, textAlign: 'auto' },
  total: { fontSize: 13, fontWeight: '600', color: c.text2 },
  muted: { fontSize: 13, color: c.text2, textAlign: 'auto' },
  add: { borderWidth: 1, borderColor: c.danger, borderStyle: 'dashed', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  addText: { color: c.danger, fontWeight: '600', fontSize: 15 },
}));
