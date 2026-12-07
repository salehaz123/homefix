import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { dueStatus } from '../lib/schedule';

const COLORS = {
  overdue: { bg: '#FEE2E2', fg: '#991B1B' },
  today: { bg: '#FEF3C7', fg: '#92400E' },
  soon: { bg: '#FEF3C7', fg: '#92400E' },
  later: { bg: '#E0E7FF', fg: '#3730A3' },
};

const ltr = (s: string) => `⁦${s}⁩`; // keep dates left-to-right in Arabic/Hebrew

/** "3 days overdue" / "Due today" / "In 5 days" / "On 2027-03-05". */
export default function DueBadge({ nextDueAt }: { nextDueAt: string }) {
  const { t } = useTranslation();
  const { status, days } = dueStatus(nextDueAt);
  const color = COLORS[status];

  const label =
    status === 'overdue'
      ? days === 1
        ? t('maintenance.due.overdueOne')
        : t('maintenance.due.overdue', { days })
      : status === 'today'
        ? t('maintenance.due.today')
        : status === 'soon'
          ? days === 1
            ? t('maintenance.due.tomorrow')
            : t('maintenance.due.soon', { days })
          : t('maintenance.due.later', { date: ltr(nextDueAt.slice(0, 10)) });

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
