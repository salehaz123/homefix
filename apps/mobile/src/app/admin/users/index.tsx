import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../../auth/AuthContext';
import { Avatar } from '../../../components/AdminUI';
import { Icon } from '../../../components/Icon';
import Pill from '../../../components/Pill';
import Screen from '../../../components/Screen';
import ScreenHeader, { Chevron } from '../../../components/ScreenHeader';
import { Chip, ChipRow, EmptyState, Grid, HeaderButton, LoadError, SearchBox, SkeletonList, Spinner } from '../../../components/ui';
import { listUsers, timeAgo, type AdminUser, type UserFilter } from '../../../lib/admin';
import { exportUsers } from '../../../lib/adminTools';
import { isRTL } from '../../../i18n';
import { makeStyles, textDir, useColors } from '../../../theme';
import { useToast } from '../../../components/Toast';

const FILTERS: UserFilter[] = ['all', 'new', 'admins', 'disabled', 'inactive'];

/** Everyone who signed up: search, filter, open one to manage it. */
export default function AdminUsers() {
  const styles = useStyles();
  const { t } = useTranslation();
  const { token } = useAuth();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const [q, setQ] = useState('');
  const params = useLocalSearchParams<{ filter?: string }>();
  const [filter, setFilter] = useState<UserFilter>(FILTERS.includes(params.filter as UserFilter) ? (params.filter as UserFilter) : 'all');
  const [exporting, setExporting] = useState(false);
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [error, setError] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const request = useRef(0);

  const load = useCallback(() => {
    const id = ++request.current;
    setError(false);
    listUsers(token!, q.trim(), filter, 1)
      .then((r) => {
        if (id !== request.current) return; // an older search answered late
        setUsers(r.users);
        setTotal(r.total);
        setPage(1);
        setMore(r.users.length < r.total);
      })
      .catch(() => setError(true));
  }, [token, q, filter]);

  // Search a moment after typing stops.
  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);
  useFocusEffect(useCallback(() => load(), [load]));

  // A filter picked on the dashboard ("2 stopped accounts") opens this page with that filter.
  useEffect(() => {
    if (FILTERS.includes(params.filter as UserFilter)) setFilter(params.filter as UserFilter);
  }, [params.filter]);

  async function download() {
    if (exporting) return;
    setExporting(true);
    try {
      await exportUsers(token!);
    } catch {
      setError(true);
    } finally {
      setExporting(false);
    }
  }

  async function loadMore() {
    setLoadingMore(true);
    try {
      const r = await listUsers(token!, q.trim(), filter, page + 1);
      setUsers((list) => [...(list ?? []), ...r.users]);
      setPage(page + 1);
      setMore((users?.length ?? 0) + r.users.length < r.total);
    } catch (err) {
      toast.showError(err);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <Screen wide>
      <ScreenHeader
        title={t('admin.tabs.users')}
        root
        right={<HeaderButton label={exporting ? t('common.loading') : t('admin.export')} icon="download-outline" tone="outline" onPress={download} />}
      />

      <View style={styles.gap}>
        <SearchBox value={q} onChange={setQ} placeholder={t('admin.searchUsers')} />
        <ChipRow>
          {FILTERS.map((f) => (
            <Chip key={f} label={t(`admin.filters.${f}`)} active={filter === f} onPress={() => setFilter(f)} />
          ))}
        </ChipRow>

        {error ? (
          <LoadError onRetry={load} />
        ) : !users ? (
          <SkeletonList />
        ) : users.length === 0 ? (
          <EmptyState icon="people-outline" text={t('admin.noUsers')} />
        ) : (
          <>
            <Text style={styles.count}>{t('admin.usersFound', { count: total })}</Text>
            <Grid columns={width >= 1000 ? 2 : 1}>
              {users.map((u) => (
                <UserCard key={u.id} user={u} />
              ))}
            </Grid>
            {more && (
              <Pressable style={styles.more} onPress={loadMore} disabled={loadingMore} accessibilityRole="button">
                {loadingMore ? <Spinner /> : <Text style={styles.moreText}>{t('admin.loadMore')}</Text>}
              </Pressable>
            )}
          </>
        )}
      </View>
    </Screen>
  );
}

function UserCard({ user: u }: { user: AdminUser }) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const dir = textDir(isRTL(i18n.language));
  return (
    <Pressable
      style={({ pressed }) => [styles.card, u.disabledAt && styles.cardOff, pressed && { opacity: 0.8 }]}
      onPress={() => router.push({ pathname: '/admin/users/[id]', params: { id: u.id } })}
      accessibilityRole="button"
      accessibilityLabel={u.name}
    >
      <Avatar name={u.name} admin={u.role === 'ADMIN'} />
      <View style={styles.info}>
        <View style={styles.nameRow}>
          <Text style={[styles.name, dir]} numberOfLines={1}>
            {u.name}
          </Text>
          {u.role === 'ADMIN' && <Pill label={t('admin.admin')} tone="accent" icon="shield-checkmark" />}
          {u.disabledAt && <Pill label={t('admin.disabled')} tone="danger" icon="ban" />}
        </View>
        <Text style={[styles.email, dir]} numberOfLines={1}>
          {u.email}
        </Text>
        <View style={styles.meta}>
          <Meta icon="tv-outline" text={String(u.counts?.appliances ?? 0)} />
          <Meta icon="construct-outline" text={String(u.counts?.repairs ?? 0)} />
          <Meta icon="sparkles-outline" text={String(u.counts?.aiRequests ?? 0)} />
          <Meta icon="time-outline" text={timeAgo(u.lastActiveAt, t)} />
        </View>
      </View>
      <Chevron color={colors.text3} />
    </Pressable>
  );
}

function Meta({ icon, text }: { icon: React.ComponentProps<typeof Icon>['name']; text: string }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.metaItem}>
      <Icon name={icon} size={13} color={colors.text2} />
      <Text style={styles.metaText}>{text}</Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  gap: { gap: 14 },
  count: { fontSize: 13, color: c.text2, fontWeight: '600', textAlign: 'auto' },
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
  cardOff: { opacity: 0.7 },
  info: { flex: 1, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  name: { fontSize: 16, fontWeight: '700', color: c.text, flexShrink: 1 },
  email: { fontSize: 13, color: c.text2 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2, marginTop: 2 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  metaText: { fontSize: 12, color: c.text2 },
  more: { alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: c.line2 },
  moreText: { fontSize: 14, fontWeight: '700', color: c.accent },
}));
