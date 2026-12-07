import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { CATEGORY_ICONS } from '../lib/appliances';
import { STEPS_PER_PROBLEM, type Problem } from '../lib/guides';

type Props = {
  problem: Problem;
  open: boolean;
  onToggle: () => void;
  /** When shown for one appliance, "report a fault" is for that appliance. */
  applianceId?: string;
};

/** One common fault: tap to see the steps, when to call a technician, and a way to report it. */
export default function ProblemCard({ problem, open, onToggle, applianceId }: Props) {
  const { t } = useTranslation();
  const k = `guides.${problem.key}`;

  return (
    <View style={[styles.card, open && styles.cardOpen]}>
      <Pressable
        onPress={onToggle}
        style={styles.head}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <Text style={styles.icon}>{CATEGORY_ICONS[problem.category]}</Text>
        <View style={styles.headTexts}>
          <Text style={styles.title}>{t(`${k}.title`)}</Text>
          {problem.pro && <Text style={styles.pro}>⚠️ {t('knowledge.proBadge')}</Text>}
        </View>
        <Text style={styles.chevron}>{open ? '−' : '+'}</Text>
      </Pressable>

      {open && (
        <View style={styles.body}>
          <Text style={styles.safety}>🔌 {t('knowledge.safety')}</Text>
          {Array.from({ length: STEPS_PER_PROBLEM }, (_, i) => (
            <View key={i} style={styles.step}>
              <View style={styles.num}>
                <Text style={styles.numText}>{i + 1}</Text>
              </View>
              <Text style={styles.stepText}>{t(`${k}.s${i + 1}`)}</Text>
            </View>
          ))}
          <View style={styles.callIf}>
            <Text style={styles.callIfLabel}>👷 {t('knowledge.callIfLabel')}</Text>
            <Text style={styles.callIfText}>{t(`${k}.callIf`)}</Text>
          </View>
          <Pressable
            style={styles.report}
            onPress={() =>
              router.push({
                pathname: '/repairs/new',
                params: { title: t(`${k}.title`), ...(applianceId ? { applianceId } : {}) },
              })
            }
            accessibilityRole="button"
          >
            <Text style={styles.reportText}>🛠️ {t('knowledge.notHelped')}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  cardOpen: { borderColor: '#93C5FD' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  icon: { fontSize: 24 },
  headTexts: { flex: 1, gap: 2 },
  title: { fontSize: 15, fontWeight: '600', color: '#0F172A', textAlign: 'auto' },
  pro: { fontSize: 12, color: '#B45309', fontWeight: '600', textAlign: 'auto' },
  chevron: { fontSize: 22, color: '#1E40AF', fontWeight: '700', width: 20, textAlign: 'center' },
  body: { paddingHorizontal: 14, paddingBottom: 14, gap: 10 },
  safety: { fontSize: 13, color: '#475569', backgroundColor: '#F1F5F9', borderRadius: 8, padding: 10, textAlign: 'auto' },
  step: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  num: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#1E40AF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  numText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  stepText: { flex: 1, fontSize: 14, color: '#1F2937', lineHeight: 20, textAlign: 'auto' },
  callIf: { backgroundColor: '#FEF3C7', borderRadius: 8, padding: 10, gap: 2 },
  callIfLabel: { fontSize: 13, fontWeight: '700', color: '#92400E', textAlign: 'auto' },
  callIfText: { fontSize: 14, color: '#78350F', textAlign: 'auto' },
  report: { borderWidth: 1, borderColor: '#1E40AF', borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  reportText: { color: '#1E40AF', fontWeight: '700', fontSize: 14 },
});
