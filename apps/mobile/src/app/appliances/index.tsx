import { useCallback, useMemo, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../auth/AuthContext';
import { CategoryIcon, Icon } from '../../components/Icon';
import Screen from '../../components/Screen';
import ScreenHeader, { Chevron } from '../../components/ScreenHeader';
import { Chip, ChipRow, EmptyState, Grid, HeaderButton, LoadError, SearchBox, SkeletonList } from '../../components/ui';
import WarrantyBadge from '../../components/WarrantyBadge';
import { isRTL } from '../../i18n';
import { listAppliances, type Appliance } from '../../lib/appliances';
import { listRepairs, type Repair } from '../../lib/repairs';
import { applianceStatus, groupRooms, roomKey, type RoomStatus } from '../../lib/rooms';
import { listTasks, type Task } from '../../lib/tasks';
import { warrantySortKey } from '../../lib/warranty';
import { makeStyles, textDir, useColors, useStatusColors } from '../../theme';
import { useHome } from '../../components/HomeProvider';

type Data = { appliances: Appliance[]; tasks: Task[]; repairs: Repair[] };

const ORDER: RoomStatus[] = ['alert', 'warn', 'ok'];

/** "My Appliances": search, filter by room, the ones that need attention first. */
export default function AppliancesPage() {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const { canEdit } = useHome();
  const { token } = useAuth();
  const { width } = useWindowDimensions();

  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState('');
  const [room, setRoom] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(false);
    Promise.all([listAppliances(token!), listTasks(token!), listRepairs(token!)])
      .then(([appliances, tasks, repairs]) => setData({ appliances, tasks, repairs }))
      .catch(() => setError(true));
  }, [token]);

  // Reload whenever the page is shown again (after adding / editing / deleting).
  useFocusEffect(load);

  const rooms = useMemo(() => (data ? groupRooms(data.appliances, data.tasks, data.repairs) : []), [data]);

  const visible = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.appliances
      .filter((a) => room === null || roomKey(a.room) === room)
      .filter(
        (a) => !q || [a.name, a.brand, a.model, a.room, t(`categories.${a.category}`)].some((v) => v?.toLowerCase().includes(q)),
      )
      .map((a) => ({ appliance: a, status: applianceStatus(a, data.tasks, data.repairs) }))
      .sort(
        (x, y) =>
          ORDER.indexOf(x.status) - ORDER.indexOf(y.status) ||
          warrantySortKey(x.appliance.warrantyUntil) - warrantySortKey(y.appliance.warrantyUntil),
      );
  }, [data, search, room, t]);

  const columns = width >= 1200 ? 3 : width >= 700 ? 2 : 1;
  const add = () => router.push('/appliances/new');

  return (
    <Screen wide>
      <ScreenHeader
        title={t('tabs.appliances')}
        right={canEdit ? <HeaderButton label={t('appliances.add')} icon="add" onPress={add} /> : undefined}
        root
      />

      {error ? (
        <LoadError onRetry={load} />
      ) : !data ? (
        <SkeletonList />
      ) : data.appliances.length === 0 ? (
        <EmptyState icon="tv-outline" title={t('appliances.emptyTitle')} text={t('appliances.empty')} action={canEdit ? t('appliances.add') : undefined} onAction={canEdit ? add : undefined} />
      ) : (
        <View style={styles.list}>
          <SearchBox value={search} onChange={setSearch} placeholder={t('appliances.search')} />

          {rooms.length > 1 && (
            <ChipRow>
              <Chip label={`${t('appliances.filterAll')} · ${data.appliances.length}`} active={room === null} onPress={() => setRoom(null)} />
              {rooms.map((r) => (
                <Chip
                  key={r.key || '-'}
                  label={`${r.name || t('dash.noRoom')} · ${r.appliances.length}`}
                  thing={r.icon}
                  active={room === r.key}
                  onPress={() => setRoom(room === r.key ? null : r.key)}
                />
              ))}
            </ChipRow>
          )}

          {visible.length === 0 && (
            <EmptyState icon="search-outline" text={t('appliances.noResults')} />
          )}

          <Grid columns={columns}>
            {visible.map(({ appliance, status }) => (
              <ApplianceCard key={appliance.id} appliance={appliance} status={status} rtl={isRTL(i18n.language)} />
            ))}
          </Grid>
        </View>
      )}
    </Screen>
  );
}

function ApplianceCard({ appliance: a, status, rtl }: { appliance: Appliance; status: RoomStatus; rtl: boolean }) {
  const styles = useStyles();
  const statusColors = useStatusColors();
  const colors = useColors();
  const { t } = useTranslation();
  const tone = statusColors[status];
  const model = [a.brand, a.model].filter(Boolean).join(' ');
  const dir = textDir(rtl);

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      onPress={() => router.push({ pathname: '/appliances/[id]', params: { id: a.id } })}
      accessibilityRole="button"
      accessibilityLabel={a.name}
    >
      <View style={[styles.iconBox, { backgroundColor: tone.bg }]}>
        <CategoryIcon category={a.category} size={26} color={tone.fg} />
        {status !== 'ok' && <View style={[styles.dot, { backgroundColor: tone.fg }]} />}
      </View>
      <View style={styles.info}>
        <Text style={[styles.name, dir]} numberOfLines={1}>
          {a.name}
        </Text>
        <Text style={[styles.sub, dir]} numberOfLines={1}>
          {model || t(`categories.${a.category}`)}
        </Text>
        <View style={styles.meta}>
          {a.room ? (
            <View style={styles.roomTag}>
              <Icon name="location-outline" size={13} color={colors.text2} />
              <Text style={[styles.roomText, dir]} numberOfLines={1}>
                {a.room}
              </Text>
            </View>
          ) : null}
          <WarrantyBadge warrantyUntil={a.warrantyUntil} />
        </View>
      </View>
      <Chevron />
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  list: { gap: 14 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
  },
  pressed: { opacity: 0.8 },
  iconBox: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: -2, end: -2, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: c.card },
  info: { flex: 1, gap: 3 },
  name: { fontSize: 16, fontWeight: '700', color: c.text },
  sub: { fontSize: 13, color: c.text2 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 3 },
  roomTag: { flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: 140 },
  roomText: { fontSize: 12, color: c.text2 },
}));
