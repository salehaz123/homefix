import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { isRTL } from '../i18n';
import { formatShekel, type Repair } from '../lib/repairs';
import { makeStyles, textDir, useColors, type Palette } from '../theme';
import { CategoryIcon, Icon, REPAIR_STATUS_ICON } from './Icon';
import Pill, { type Tone } from './Pill';

const STATUS_TONE: Record<Repair['status'], Tone> = { OPEN: 'danger', IN_PROGRESS: 'warn', FIXED: 'ok' };
const STATUS_LOOK: Record<Repair['status'], (c: Palette) => { fg: string; bg: string }> = {
  OPEN: (c) => ({ fg: c.danger, bg: c.dangerSoft }),
  IN_PROGRESS: (c) => ({ fg: c.warn, bg: c.warnSoft }),
  FIXED: (c) => ({ fg: c.ok, bg: c.okSoft }),
};

const ltr = (s: string) => `⁦${s}⁩`;

export function StatusBadge({ status }: { status: Repair['status'] }) {
  const { t } = useTranslation();
  return <Pill label={t(`repairs.status.${status}`)} tone={STATUS_TONE[status]} icon={REPAIR_STATUS_ICON[status]} />;
}

/** One repair in a list: what broke, on which appliance, status, date, cost and technician. */
export default function RepairCard({ repair, showAppliance = true }: { repair: Repair; showAppliance?: boolean }) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const look = STATUS_LOOK[repair.status](colors);
  const dir = textDir(isRTL(i18n.language));

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      onPress={() => router.push({ pathname: '/repairs/[id]', params: { id: repair.id } })}
      accessibilityRole="button"
    >
      <View style={[styles.iconBox, { backgroundColor: look.bg }]}>
        <CategoryIcon category={repair.appliance.category} size={23} color={look.fg} />
      </View>
      <View style={styles.info}>
        <View style={styles.top}>
          <Text style={[styles.title, dir]} numberOfLines={2}>
            {repair.title}
          </Text>
          {repair.cost !== null && <Text style={styles.cost}>{ltr(formatShekel(Number(repair.cost)))}</Text>}
        </View>
        <View style={styles.metaRow}>
          {showAppliance && (
            <Text style={[styles.meta, dir]} numberOfLines={1}>
              {repair.appliance.name}
            </Text>
          )}
          <View style={styles.metaItem}>
            <Icon name="calendar-outline" size={12} color={colors.text2} />
            <Text style={styles.meta}>{ltr(repair.reportedAt.slice(0, 10))}</Text>
          </View>
          {repair.technicianName ? (
            <View style={styles.metaItem}>
              <Icon name="person-outline" size={12} color={colors.text2} />
              <Text style={[styles.meta, dir]} numberOfLines={1}>
                {repair.technicianName}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={styles.bottom}>
          <StatusBadge status={repair.status} />
          {!repair.cost && repair.status === 'FIXED' && <Text style={styles.muted}>{t('repairs.noCost')}</Text>}
        </View>
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  card: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
  },
  pressed: { opacity: 0.8 },
  iconBox: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, gap: 5 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  title: { flex: 1, fontSize: 15, fontWeight: '700', color: c.text },
  cost: { fontSize: 15, fontWeight: '800', color: c.text },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 2 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: 160 },
  meta: { fontSize: 12, color: c.text2 },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  muted: { fontSize: 12, color: c.text3 },
}));
