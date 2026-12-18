import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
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
import { colors, WIDE_SCREEN } from '../theme';

type HomeData = { appliances: Appliance[]; tasks: Task[]; repairs: Repair[] };

/** Good morning / afternoon / evening, by the user's clock. */
function greetingKey(hour = new Date().getHours()) {
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
}

/**
 * Home: ask the assistant, the home's health, what to do today, and the rooms.
 * On wide screens the same pieces sit in two columns with a row of numbers on top.
 */
export default function HomePage() {
  const { t } = useTranslation();
  const { user, token, logout } = useAuth();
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
    await completeTask(token!, taskId).catch(() => {});
    load();
  }

  const name = user?.name?.split(' ')[0] ?? '';
  const greeting = t(`dash.greeting.${greetingKey()}`, { name });

  if (!data) {
    return (
      <View style={styles.center}>
        {error ? (
          <>
            <Text style={styles.error}>{t('dash.loadError')}</Text>
            <Pressable style={styles.retry} onPress={load} accessibilityRole="button">
              <Text style={styles.retryText}>{t('dash.retry')}</Text>
            </Pressable>
          </>
        ) : (
          <ActivityIndicator size="large" color={colors.accent} />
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
          <Icon name="checkmark-done-circle-outline" size={26} color={colors.green} />
          <Text style={styles.allDoneText}>{t('dash.allDone')}</Text>
        </View>
      ) : (
        today.map((item) => <TodayRow key={`${item.kind}-${item.id}`} item={item} onDone={markDone} />)
      )}
    </View>
  );

  const roomsSection = (
    <View style={styles.gap10}>
      <SectionTitle title={t('dash.rooms')} action={`+ ${t('dash.addAppliance')}`} onAction={() => router.push('/appliances/new')} />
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
        <Icon name="add" size={20} color="#FFFFFF" />
        <Text style={styles.primaryText}>{t('dash.addFirst')}</Text>
      </Pressable>
    </View>
  );

  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.content, wide && styles.contentWide]}>
      <Text style={styles.hello}>{greeting}</Text>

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
          <Pressable style={styles.logout} onPress={logout} accessibilityRole="button">
            <Icon name="log-out-outline" size={18} color={colors.text2} />
            <Text style={styles.logoutText}>{t('auth.logout')}</Text>
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'alert' }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, tone === 'alert' && { color: colors.red }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 32, gap: 14, width: '100%', maxWidth: 640, alignSelf: 'center' },
  contentWide: { maxWidth: 1200, padding: 28, gap: 18 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: colors.bg },
  error: { color: colors.red, textAlign: 'center' },
  retry: { borderWidth: 1, borderColor: colors.accent, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 8 },
  retryText: { color: colors.accent, fontWeight: '700' },
  hello: { fontSize: 24, fontWeight: '800', color: colors.text, textAlign: 'auto' },
  gap10: { gap: 10 },
  rooms: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  allDone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.greenSoft,
    borderRadius: 16,
    padding: 14,
  },
  allDoneText: { flex: 1, color: colors.green, fontWeight: '600', fontSize: 14, textAlign: 'auto' },
  welcome: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  welcomeTitle: { fontSize: 19, fontWeight: '800', color: colors.text, textAlign: 'center' },
  welcomeText: { fontSize: 14, color: colors.text2, textAlign: 'center', maxWidth: 420 },
  primary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.accent,
    borderRadius: 14,
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginTop: 4,
  },
  primaryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  logout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 14 },
  logoutText: { color: colors.text2, fontSize: 14 },
  stats: { flexDirection: 'row', gap: 14, alignItems: 'stretch' },
  statHealth: { flex: 2 },
  stat: {
    flex: 1,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 20,
    padding: 16,
    justifyContent: 'center',
    gap: 4,
  },
  statLabel: { fontSize: 13, color: colors.text2, textAlign: 'auto' },
  statValue: { fontSize: 26, fontWeight: '800', color: colors.text, textAlign: 'auto' },
  columns: { flexDirection: 'row', gap: 18, alignItems: 'flex-start' },
  colMain: { flex: 3, gap: 10 },
  colSide: { flex: 2, gap: 18 },
  askPanel: { backgroundColor: colors.accentSoft, borderRadius: 20, padding: 16, gap: 10 },
  askPanelTitle: { fontSize: 17, fontWeight: '800', color: colors.accent, textAlign: 'auto' },
});
