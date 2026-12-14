import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import Screen from '../components/Screen';
import { listAppliances, type Appliance } from '../lib/appliances';
import { dueStatus } from '../lib/schedule';
import { listRepairs, type Repair } from '../lib/repairs';
import { syncDeviceAlerts } from '../lib/syncDeviceAlerts';
import { listTasks, taskTitle, type Task } from '../lib/tasks';
import { warrantyStatus } from '../lib/warranty';

// Each section opens a page. Sections without a page yet show "Coming soon".
const SECTIONS: { key: string; icon: string; href?: Href }[] = [
  { key: 'appliances', icon: '🔌', href: '/appliances' },
  { key: 'maintenance', icon: '🗓️', href: '/maintenance' },
  { key: 'reminders', icon: '🔔', href: '/notifications' },
  { key: 'nightCheck', icon: '🌙', href: '/night-check' },
  { key: 'repairs', icon: '🛠️', href: '/repairs' },
  { key: 'knowledge', icon: '📘', href: '/knowledge' },
];

/** Home page: a short summary of the home, then the sections. */
export default function HomePage() {
  const { t } = useTranslation();
  const { user, token, logout } = useAuth();
  const [appliances, setAppliances] = useState<Appliance[] | null>(null);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [repairs, setRepairs] = useState<Repair[] | null>(null);

  // Reload the summary every time the page is shown (e.g. after adding an appliance).
  useFocusEffect(
    useCallback(() => {
      listAppliances(token!)
        .then(setAppliances)
        .catch(() => setAppliances(null));
      listTasks(token!)
        .then(setTasks)
        .catch(() => setTasks(null));
      listRepairs(token!)
        .then(setRepairs)
        .catch(() => setRepairs(null));
      syncDeviceAlerts(token!, t); // keep phone alerts in step with any changes
    }, [token, t]),
  );

  const expiring = (appliances ?? []).filter((a) => warrantyStatus(a.warrantyUntil).status === 'expiring');
  const expired = (appliances ?? []).filter((a) => warrantyStatus(a.warrantyUntil).status === 'expired');
  const overdueTasks = (tasks ?? []).filter((task) => dueStatus(task.nextDueAt).status === 'overdue');
  const openRepairs = (repairs ?? []).filter((r) => r.status !== 'FIXED');
  const weekTasks = (tasks ?? []).filter((task) => ['today', 'soon'].includes(dueStatus(task.nextDueAt).status));

  return (
    <Screen>
      <View style={styles.container}>
        <Text style={styles.title}>{t('home.hello', { name: user?.name ?? '' })}</Text>
        <Text style={styles.subtitle}>{t('home.subtitle')}</Text>

        <Pressable style={styles.assistant} onPress={() => router.push('/assistant')} accessibilityRole="button">
          <Text style={styles.assistantIcon}>🤖</Text>
          <View style={styles.assistantTexts}>
            <Text style={styles.assistantTitle}>{t('assistant.banner.title')}</Text>
            <Text style={styles.assistantText}>{t('assistant.banner.text')}</Text>
          </View>
        </Pressable>

        {appliances && (
          <View style={styles.stats}>
            <Stat value={appliances.length} label={t('dashboard.appliances')} color="#1E40AF" />
            <Stat value={expiring.length} label={t('dashboard.expiringSoon')} color="#B45309" />
            <Stat value={expired.length} label={t('dashboard.expired')} color="#B91C1C" />
          </View>
        )}

        {tasks && (
          <View style={styles.stats}>
            <Stat value={overdueTasks.length} label={t('dashboard.tasksOverdue')} color="#B91C1C" />
            <Stat value={weekTasks.length} label={t('dashboard.tasksThisWeek')} color="#B45309" />
            <Stat value={tasks.length} label={t('dashboard.tasksTotal')} color="#1E40AF" />
          </View>
        )}

        {overdueTasks.length > 0 && (
          <Pressable style={styles.alertRed} onPress={() => router.push('/maintenance')} accessibilityRole="button">
            <Text style={styles.alertRedText}>
              🔧 {t('dashboard.overdueAlert', { names: overdueTasks.map((task) => taskTitle(task, t)).join(', ') })}
            </Text>
          </Pressable>
        )}

        {openRepairs.length > 0 && (
          <Pressable style={styles.alertRed} onPress={() => router.push('/repairs')} accessibilityRole="button">
            <Text style={styles.alertRedText}>
              🛠️ {t('dashboard.openRepairsAlert', { names: openRepairs.map((r) => r.title).join(', ') })}
            </Text>
          </Pressable>
        )}

        {expiring.length > 0 && (
          <Pressable style={styles.alert} onPress={() => router.push('/appliances')} accessibilityRole="button">
            <Text style={styles.alertText}>
              ⚠️ {t('dashboard.expiringAlert', { names: expiring.map((a) => a.name).join(', ') })}
            </Text>
          </Pressable>
        )}

        {SECTIONS.map(({ key, icon, href }) => (
          <Pressable
            key={key}
            style={[styles.card, !href && styles.cardDisabled]}
            onPress={() => href && router.push(href)}
            disabled={!href}
            accessibilityRole="button"
          >
            <Text style={styles.cardText}>
              {icon} {t(`nav.${key}`)}
            </Text>
            {!href && <Text style={styles.soon}>{t('home.soon')}</Text>}
          </Pressable>
        ))}

        <Pressable style={styles.logout} onPress={logout} accessibilityRole="button">
          <Text style={styles.logoutText}>{t('auth.logout')}</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

function Stat({ value, label, color }: { value: number; label: string; color: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  assistant: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#1E40AF',
    borderRadius: 16,
    padding: 16,
  },
  assistantIcon: { fontSize: 34 },
  assistantTexts: { flex: 1, gap: 2 },
  assistantTitle: { fontSize: 17, fontWeight: '700', color: '#FFFFFF', textAlign: 'auto' },
  assistantText: { fontSize: 13, color: '#DBEAFE', textAlign: 'auto' },
  title: { fontSize: 24, fontWeight: '700', color: '#0F172A', textAlign: 'auto' },
  subtitle: { fontSize: 15, color: '#475569', marginBottom: 4, textAlign: 'auto' },
  stats: { flexDirection: 'row', gap: 10 },
  stat: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 14,
    alignItems: 'center',
  },
  statValue: { fontSize: 26, fontWeight: '700' },
  statLabel: { fontSize: 12, color: '#64748B', textAlign: 'center', marginTop: 2 },
  alert: { backgroundColor: '#FEF3C7', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#FCD34D' },
  alertText: { color: '#92400E', fontSize: 14, fontWeight: '600', textAlign: 'auto' },
  alertRed: { backgroundColor: '#FEE2E2', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#FCA5A5' },
  alertRedText: { color: '#991B1B', fontSize: 14, fontWeight: '600', textAlign: 'auto' },
  card: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardDisabled: { opacity: 0.6 },
  cardText: { fontSize: 16, color: '#0F172A', textAlign: 'auto' },
  soon: { fontSize: 12, color: '#64748B' },
  logout: { marginTop: 8, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: '#FCA5A5', alignItems: 'center' },
  logoutText: { color: '#B91C1C', fontSize: 15, fontWeight: '600' },
});
