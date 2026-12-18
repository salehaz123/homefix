import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { STEPS_PER_PROBLEM, type Problem } from '../lib/guides';
import { makeStyles, useColors } from '../theme';
import { IconLabel } from './ui';
import { CategoryIcon, Icon } from './Icon';

type Props = {
  problem: Problem;
  open: boolean;
  onToggle: () => void;
  /** When shown for one appliance, "report a fault" is for that appliance. */
  applianceId?: string;
};

/** One common fault: tap to see the steps, when to call a technician, and a way to report it. */
export default function ProblemCard({ problem, open, onToggle, applianceId }: Props) {
  const styles = useStyles();
  const colors = useColors();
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
        <View style={styles.icon}>
          <CategoryIcon category={problem.category} size={22} color={colors.accent} />
        </View>
        <View style={styles.headTexts}>
          <Text style={styles.title}>{t(`${k}.title`)}</Text>
          {problem.pro && <IconLabel icon="warning-outline" style={styles.pro} text={t('knowledge.proBadge')} />}
        </View>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.accent} />
      </Pressable>

      {open && (
        <View style={styles.body}>
          <IconLabel icon="flash-off-outline" style={styles.safety} text={t('knowledge.safety')} />
          {Array.from({ length: STEPS_PER_PROBLEM }, (_, i) => (
            <View key={i} style={styles.step}>
              <View style={styles.num}>
                <Text style={styles.numText}>{i + 1}</Text>
              </View>
              <Text style={styles.stepText}>{t(`${k}.s${i + 1}`)}</Text>
            </View>
          ))}
          <View style={styles.callIf}>
            <IconLabel icon="person-outline" style={styles.callIfLabel} text={t('knowledge.callIfLabel')} />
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
            <IconLabel icon="construct-outline" style={styles.reportText} text={t('knowledge.notHelped')} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  card: { backgroundColor: c.card, borderRadius: 12, borderWidth: 1, borderColor: c.line },
  cardOpen: { borderColor: c.accentLine },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  icon: { width: 42, height: 42, borderRadius: 13, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  headTexts: { flex: 1, gap: 2 },
  title: { fontSize: 15, fontWeight: '600', color: c.text, textAlign: 'auto' },
  pro: { fontSize: 12, color: c.warn, fontWeight: '600', textAlign: 'auto' },
  body: { paddingHorizontal: 14, paddingBottom: 14, gap: 10 },
  safety: { fontSize: 13, color: c.text2, backgroundColor: c.chip, borderRadius: 8, padding: 10, textAlign: 'auto' },
  step: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  num: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  numText: { color: c.onPrimary, fontWeight: '700', fontSize: 13 },
  stepText: { flex: 1, fontSize: 14, color: c.text, lineHeight: 20, textAlign: 'auto' },
  callIf: { backgroundColor: c.warnSoft, borderRadius: 8, padding: 10, gap: 2 },
  callIfLabel: { fontSize: 13, fontWeight: '700', color: c.warnText, textAlign: 'auto' },
  callIfText: { fontSize: 14, color: c.warnText, textAlign: 'auto' },
  report: { borderWidth: 1, borderColor: c.primary, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  reportText: { color: c.accent, fontWeight: '700', fontSize: 14 },
}));
