import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { warrantyStatus } from '../lib/warranty';

const COLORS = {
  active: { bg: '#DCFCE7', fg: '#166534' },
  expiring: { bg: '#FEF3C7', fg: '#92400E' },
  expired: { bg: '#FEE2E2', fg: '#991B1B' },
  none: { bg: '#F1F5F9', fg: '#475569' },
};

// Keeps a date left-to-right inside Arabic/Hebrew text.
const ltr = (s: string) => `⁦${s}⁩`;

/** Small colored label: warranty valid / ending soon / expired / none. */
export default function WarrantyBadge({ warrantyUntil }: { warrantyUntil: string | null }) {
  const { t } = useTranslation();
  const { status, daysLeft } = warrantyStatus(warrantyUntil);
  const color = COLORS[status];

  let label: string;
  if (status === 'expiring') {
    label =
      daysLeft === 0
        ? t('warranty.endsToday')
        : daysLeft === 1
          ? t('warranty.endsTomorrow')
          : t('warranty.expiring', { days: daysLeft });
  } else if (status === 'active') {
    label = t('warranty.active', { date: ltr(warrantyUntil!.slice(0, 10)) });
  } else {
    label = t(`warranty.${status}`);
  }

  return (
    <View style={[styles.badge, { backgroundColor: color.bg }]}>
      <Text style={[styles.text, { color: color.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  text: { fontSize: 12, fontWeight: '600' },
});
