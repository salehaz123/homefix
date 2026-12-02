import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { CATEGORY_ICONS } from '../lib/appliances';
import { formatShekel, STATUS_ICONS, type Repair } from '../lib/repairs';

const STATUS_COLORS = {
  OPEN: { bg: '#FEE2E2', fg: '#991B1B' },
  IN_PROGRESS: { bg: '#FEF3C7', fg: '#92400E' },
  FIXED: { bg: '#DCFCE7', fg: '#166534' },
};

const ltr = (s: string) => `⁦${s}⁩`;

export function StatusBadge({ status }: { status: Repair['status'] }) {
  const { t } = useTranslation();
  const c = STATUS_COLORS[status];
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <Text style={[styles.badgeText, { color: c.fg }]}>
        {STATUS_ICONS[status]} {t(`repairs.status.${status}`)}
      </Text>
    </View>
  );
}

/** One repair in a list: what broke, on which appliance, status, date, cost and technician. */
export default function RepairCard({ repair, showAppliance = true }: { repair: Repair; showAppliance?: boolean }) {
  const { t } = useTranslation();
  const details = [
    showAppliance ? `${CATEGORY_ICONS[repair.appliance.category]} ${repair.appliance.name}` : null,
    ltr(repair.reportedAt.slice(0, 10)),
    repair.technicianName ? `👷 ${repair.technicianName}` : null,
  ].filter(Boolean);

  return (
    <Pressable
      style={styles.card}
      onPress={() => router.push({ pathname: '/repairs/[id]', params: { id: repair.id } })}
      accessibilityRole="button"
    >
      <View style={styles.top}>
        <Text style={styles.title}>{repair.title}</Text>
        {repair.cost !== null && <Text style={styles.cost}>{ltr(formatShekel(Number(repair.cost)))}</Text>}
      </View>
      <Text style={styles.details}>{details.join(' · ')}</Text>
      <StatusBadge status={repair.status} />
      {!repair.cost && repair.status === 'FIXED' && <Text style={styles.muted}>{t('repairs.noCost')}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', gap: 6 },
  top: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontSize: 15, fontWeight: '600', color: '#0F172A', textAlign: 'auto' },
  cost: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  details: { fontSize: 13, color: '#64748B', textAlign: 'auto' },
  muted: { fontSize: 12, color: '#94A3B8', textAlign: 'auto' },
  badge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 12, fontWeight: '600' },
});
