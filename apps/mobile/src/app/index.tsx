import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { AskBox, HealthCard, RoomTile, SectionTitle, TodayRow } from '../components/HomeWidgets';
import { Icon } from '../components/Icon';
import { listAppliances, type Appliance } from '../lib/appliances';
import { homeHealth, todayItems } from '../lib/health';
import { costInYear, formatShekel, listRepairs, type Repair } from '../lib/repairs';
import { groupRooms } from '../lib/rooms';
import { syncDeviceAlerts } from '../lib/syncDeviceAlerts';
import { completeTask, listTasks, type Task } from '../lib/tasks';
import { makeStyles, useColors, WIDE_SCREEN } from '../theme';
import { Skeleton } from '../components/ui';
import { useToast } from '../components/Toast';
import { useHome } from '../components/HomeProvider';

type HomeData = { appliances: Appliance[]; tasks: Task[]; repairs: Repair[] };

/** Good morning / afternoon / evening, by the user's clock. */
function greetingKey(hour = new Date().getHours()) {
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
}

/**
 * Home: ask the assistant, the home's health, what to do today, and the rooms.
 * On wide screens the same pieces sit in two columns with a row of numbers on top.
 */
/** The start page: admins go straight to their dashboard; everyone else sees their home. */
export default function StartPage() {
  const { isAdmin } = useAuth();
  return isAdmin ? <Redirect href="/admin" /> : <HomePage />;
}

function HomePage() {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const { user, token, logout } = useAuth();
  const toast = useToast();
  const { canEdit } = useHome();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_SCREEN;
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    Promise.all([listAppliances(token!), listTasks(token!), listRepairs(token!)])
      .then(([appliances, tasks, repairs]) => {
        setData({ appliances, tasks, repairs });
        setError(false);
      })
      .catch(() => setError(true));
  }, [token]);

  // Reload every time the page is shown (e.g. after adding an appliance).
  useFocusEffect(
    useCallback(() => {
      load();
      syncDeviceAlerts(token!, t); // keep phone alerts in step with any changes
    }, [load, token, t]),
  );

  async function markDone(taskId: string) {
    try {
      await completeTask(token!, taskId);
    } catch (err) {
      toast.showError(err);
    }
    load();
  }

  const name = user?.name?.split(' ')[0] ?? '';
  const greeting = t(`dash.greeting.${greetingKey()}`, { name });

  if (!data) {
    return (
      <View style={error ? styles.center : styles.skeletonPage}>
        {error ? (
          <>
            <Text style={styles.error}>{t('dash.loadError')}</Text>
            <Pressable style={styles.retry} onPress={load} accessibilityRole="button">
              <Text style={styles.retryText}>{t('dash.retry')}</Text>
            </Pressable>
          </>
        ) : (
          <View style={styles.skeleton}>
            <Skeleton width="55%" height={26} />
            <Skeleton height={50} radius={22} />
            <Skeleton height={130} radius={22} />
            <Skeleton width="30%" height={18} />
            <Skeleton height={64} radius={16} />
            <Skeleton height={64} radius={16} />
          </View>
        )}
      </View>
    );
  }

  const health = homeHealth(data);
  const today = todayItems(data, undefined, wide ? 6 : 4);
  const rooms = groupRooms(data.appliances, data.tasks, data.repairs);
  const empty = data.appliances.length === 0;

  const todaySection = (
    <View style={styles.gap10}>
      <SectionTitle title={t('dash.today')} action={t('dash.seeAll')} onAction={() => router.navigate('/maintenance')} />
      {today.length === 0 ? (
        <View style={styles.allDone}>
          <Icon name="checkmark-done-circle-outline" size={26} color={colors.ok} />
          <Text style={styles.allDoneText}>{t('dash.allDone')}</Text>
        </View>
      ) : (
        today.map((item) => <TodayRow key={`${item.kind}-${item.id}`} item={item} onDone={markDone} />)
      )}
    </View>
  );

  const roomsSection = (
    <View style={styles.gap10}>
      <SectionTitle
        title={t('dash.rooms')}
        action={canEdit ? `+ ${t('dash.addAppliance')}` : undefined}
        onAction={canEdit ? () => router.push('/appliances/new') : undefined}
      />
      <View style={styles.rooms}>
        {rooms.map((room) => (
          <RoomTile key={room.key || '-'} room={room} />
        ))}
      </View>
    </View>
  );

  const firstRun = (
    <View style={styles.welcome}>
      <Icon name="home-outline" size={34} color={colors.accent} />
      <Text style={styles.welcomeTitle}>{t('dash.firstTitle')}</Text>
      <Text style={styles.welcomeText}>{t('dash.firstText')}</Text>
      <Pressable style={styles.primary} onPress={() => router.push('/appliances/new')} accessibilityRole="button">
        <Icon name="add" size={20} color={colors.onPrimary} />
        <Text style={styles.primaryText}>{t('dash.addFirst')}</Text>
      </Pressable>
    </View>
  );

  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.content, wide && styles.contentWide]}>
      <Text style={styles.hello}>{greeting}</Text>
      {!canEdit && (
        <View style={styles.viewer}>
          <Icon name="eye-outline" size={18} color={colors.text2} />
          <Text style={styles.viewerText}>{t('household.viewerNote')}</Text>
        </View>
      )}

      {wide ? (
        <>
          <View style={styles.stats}>
            <View style={styles.statHealth}>
              <HealthCard health={health} />
            </View>
            <Stat label={t('dashboard.appliances')} value={String(data.appliances.length)} />
            <Stat label={t('dashboard.tasksOverdue')} value={String(health.overdue)} tone={health.overdue ? 'alert' : undefined} />
            <Stat
              label={t('dash.spentThisYear')}
              value={formatShekel(costInYear(data.repairs, new Date().getFullYear()))}
            />
          </View>
          <View style={styles.columns}>
            <View style={styles.colMain}>{empty ? firstRun : todaySection}</View>
            <View style={styles.colSide}>
              <View style={styles.askPanel}>
                <Text style={styles.askPanelTitle}>{t('dash.askTitle')}</Text>
                <AskBox />
              </View>
              {!empty && roomsSection}
            </View>
          </View>
        </>
      ) : (
        <>
          <AskBox />
          {empty ? (
            firstRun
          ) : (
            <>
              <HealthCard health={health} />
              {todaySection}
              {roomsSection}
            </>
          )}
          <View style={styles.bottomLinks}>
            <Pressable style={styles.logout} onPress={() => router.push('/household')} accessibilityRole="link">
              <Icon name="people-outline" size={18} color={colors.text2} />
              <Text style={styles.logoutText}>{t('tabs.household')}</Text>
            </Pressable>
            <Pressable style={styles.logout} onPress={() => router.push('/report')} accessibilityRole="link">
              <Icon name="document-text-outline" size={18} color={colors.text2} />
              <Text style={styles.logoutText}>{t('tabs.report')}</Text>
            </Pressable>
            <Pressable style={styles.logout} onPress={() => router.push({ pathname: '/feedback', params: { from: '/' } })} accessibilityRole="button">
              <Icon name="bug-outline" size={18} color={colors.text2} />
              <Text style={styles.logoutText}>{t('feedback.menu')}</Text>
            </Pressable>
            <Pressable style={styles.logout} onPress={logout} accessibilityRole="button">
              <Icon name="log-out-outline" size={18} color={colors.text2} />
              <Text style={styles.logoutText}>{t('auth.logout')}</Text>
            </Pressable>
          </View>
        </>
      )}
    </ScrollView>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'alert' }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, tone === 'alert' && { color: colors.danger }]}>{value}</Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  page: { flex: 1, backgroundColor: c.bg },
  content: { padding: 16, paddingBottom: 32, gap: 14, width: '100%', maxWidth: 640, alignSelf: 'center' },
  contentWide: { maxWidth: 1200, padding: 28, gap: 18 },
  skeletonPage: { flex: 1, padding: 16, backgroundColor: c.bg },
  skeleton: { width: '100%', maxWidth: 560, alignSelf: 'center', gap: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: c.bg },
  error: { color: c.danger, textAlign: 'center' },
  retry: { borderWidth: 1, borderColor: c.accent, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 8 },
  retryText: { color: c.accent, fontWeight: '700' },
  hello: { fontSize: 24, fontWeight: '800', color: c.text, textAlign: 'auto' },
  gap10: { gap: 10 },
  rooms: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  allDone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: c.okSoft,
    borderRadius: 16,
    padding: 14,
  },
  allDoneText: { flex: 1, color: c.ok, fontWeight: '600', fontSize: 14, textAlign: 'auto' },
  welcome: {
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  welcomeTitle: { fontSize: 19, fontWeight: '800', color: c.text, textAlign: 'center' },
  welcomeText: { fontSize: 14, color: c.text2, textAlign: 'center', maxWidth: 420 },
  primary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: c.primary,
    borderRadius: 14,
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginTop: 4,
  },
  primaryText: { color: c.onPrimary, fontWeight: '700', fontSize: 15 },
  viewer: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, backgroundColor: c.card2, borderWidth: 1, borderColor: c.line },
  viewerText: { flex: 1, fontSize: 13.5, color: c.text2 },
  bottomLinks: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', columnGap: 20 },
  logout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 14 },
  logoutText: { color: c.text2, fontSize: 14 },
  stats: { flexDirection: 'row', gap: 14, alignItems: 'stretch' },
  statHealth: { flex: 2 },
  stat: {
    flex: 1,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 20,
    padding: 16,
    justifyContent: 'center',
    gap: 4,
  },
  statLabel: { fontSize: 13, color: c.text2, textAlign: 'auto' },
  statValue: { fontSize: 26, fontWeight: '800', color: c.text, textAlign: 'auto' },
  columns: { flexDirection: 'row', gap: 18, alignItems: 'flex-start' },
  colMain: { flex: 3, gap: 10 },
  colSide: { flex: 2, gap: 18 },
  askPanel: { backgroundColor: c.accentSoft, borderRadius: 20, padding: 16, gap: 10 },
  askPanelTitle: { fontSize: 17, fontWeight: '800', color: c.accent, textAlign: 'auto' },
}));
