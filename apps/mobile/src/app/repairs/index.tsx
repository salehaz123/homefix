import { useCallback, useMemo, useState } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../auth/AuthContext';
import { Icon, type IconName } from '../../components/Icon';
import RepairCard from '../../components/RepairCard';
import Screen from '../../components/Screen';
import ScreenHeader from '../../components/ScreenHeader';
import { Chip, ChipRow, EmptyState, Grid, HeaderButton, LoadError, SkeletonList } from '../../components/ui';
import { costInYear, formatShekel, listRepairs, totalCost, type Repair } from '../../lib/repairs';
import { makeStyles, useColors } from '../../theme';
import { useHome } from '../../components/HomeProvider';

const FILTERS = ['ALL', 'NOT_FIXED', 'FIXED'] as const;
type Filter = (typeof FILTERS)[number];
const FILTER_ICON: Record<Filter, IconName> = { ALL: 'list', NOT_FIXED: 'alert-circle-outline', FIXED: 'checkmark-circle-outline' };

const ltr = (s: string) => `⁦${s}⁩`;

/** Repair log: every fault in the home, what it cost, filter by open / fixed. */
export default function RepairsPage() {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const { canEdit } = useHome();
  const { token } = useAuth();
  const { width } = useWindowDimensions();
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
  const report = () => router.push('/repairs/new');
  const twoColumns = width >= 1000;

  return (
    <Screen wide={twoColumns}>
      <ScreenHeader
        title={t('repairs.sectionTitle')}
        right={canEdit ? <HeaderButton label={t('repairs.reportShort')} icon="construct-outline" tone="danger" onPress={report} /> : undefined}
        root
      />

      {error ? (
        <LoadError onRetry={load} />
      ) : !repairs ? (
        <SkeletonList />
      ) : repairs.length === 0 ? (
        <EmptyState icon="construct-outline" title={t('repairs.emptyTitle')} text={t('repairs.empty')} action={t('repairs.reportShort')} onAction={report} />
      ) : (
        <View style={styles.list}>
          <View style={styles.stats}>
            <Stat icon="alert-circle" value={String(open)} label={t('repairs.openCount')} color={colors.danger} bg={colors.dangerSoft} />
            <Stat
              icon="wallet-outline"
              value={ltr(formatShekel(costInYear(repairs, year)))}
              label={t('repairs.spentThisYear', { year })}
              color={colors.accent}
              bg={colors.accentSoft}
            />
            <Stat icon="cash-outline" value={ltr(formatShekel(totalCost(repairs)))} label={t('repairs.spentTotal')} color={colors.text} bg={colors.chip} />
          </View>

          <ChipRow>
            {FILTERS.map((f) => (
              <Chip key={f} label={t(`repairs.filters.${f}`)} icon={FILTER_ICON[f]} active={filter === f} onPress={() => setFilter(f)} />
            ))}
          </ChipRow>

          {visible.length === 0 && <EmptyState icon="checkmark-done-outline" text={t('appliances.noResults')} />}
          <Grid columns={twoColumns ? 2 : 1}>
            {visible.map((r) => (
              <RepairCard key={r.id} repair={r} />
            ))}
          </Grid>
        </View>
      )}
    </Screen>
  );
}

function Stat({ icon, value, label, color, bg }: { icon: IconName; value: string; label: string; color: string; bg: string }) {
  const styles = useStyles();
  return (
    <View style={[styles.stat, { backgroundColor: bg }]}>
      <Icon name={icon} size={18} color={color} />
      <Text style={[styles.statValue, { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  list: { gap: 14 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center', gap: 2 },
  statValue: { fontSize: 19, fontWeight: '800' },
  statLabel: { fontSize: 12, color: c.textMid, fontWeight: '600', textAlign: 'center' },
}));
