import { useCallback, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../auth/AuthContext';
import { Avatar, BarChart, HBar, KpiCard, LogRow } from '../../components/AdminUI';
import { CategoryIcon, Icon, type IconName } from '../../components/Icon';
import Screen from '../../components/Screen';
import ScreenHeader, { Chevron } from '../../components/ScreenHeader';
import { Card, CardTitle, Chip, ChipRow, Grid, IconButton, LoadError, Skeleton } from '../../components/ui';
import { isRTL } from '../../i18n';
import { compact, formatBytes, getOverview, getSystem, timeAgo, uptime, type Overview, type SystemStatus } from '../../lib/admin';
import { formatShekel } from '../../lib/repairs';
import { makeStyles, textDir, useColors, WIDE_SCREEN } from '../../theme';

type ChartKey = 'signups' | 'aiRequests' | 'repairs';

const ltr = (s: string) => `⁦${s}⁩`;

/** Admin dashboard: the whole app at a glance. */
export default function AdminDashboard() {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const { token, user, logout } = useAuth();
  const { width } = useWindowDimensions();
  const dir = textDir(isRTL(i18n.language));
  const [data, setData] = useState<Overview | null>(null);
  const [system, setSystem] = useState<SystemStatus | null>(null);
  const [error, setError] = useState(false);
  const [chart, setChart] = useState<ChartKey>('signups');
  const [updated, setUpdated] = useState<Date | null>(null);

  const load = useCallback(() => {
    setError(false);
    Promise.all([getOverview(token!), getSystem(token!)])
      .then(([overview, status]) => {
        setData(overview);
        setSystem(status);
        setUpdated(new Date());
      })
      .catch(() => setError(true));
  }, [token]);

  useFocusEffect(load);

  const wide = width >= 1000;
  const kpiColumns = width >= 1200 ? 4 : 2;

  const header = (
    <ScreenHeader
      title={t('admin.title')}
      root
      right={<IconButton icon="refresh" label={t('admin.refresh')} onPress={load} />}
    />
  );

  if (error) {
    return (
      <Screen wide>
        {header}
        <LoadError onRetry={load} />
      </Screen>
    );
  }

  if (!data || !system) {
    return (
      <Screen wide>
        {header}
        <View style={styles.gap}>
          <Skeleton height={44} radius={14} />
          <Grid columns={kpiColumns}>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} height={104} radius={18} />
            ))}
          </Grid>
          <Skeleton height={220} radius={18} />
        </View>
      </Screen>
    );
  }

  const { users, appliances, repairs, ai, tasks } = data;
  const repairTotal = repairs.open + repairs.inProgress + repairs.fixed;
  const topCategories = appliances.byCategory.slice(0, 6);
  const chartColor = chart === 'signups' ? colors.primary : chart === 'aiRequests' ? colors.violet : colors.danger;

  const kpis = (
    <Grid columns={kpiColumns}>
      <KpiCard
        icon="people"
        label={t('admin.kpi.users')}
        value={compact(users.total)}
        sub={t('admin.kpi.newThisWeek', { count: users.new7 })}
        onPress={() => router.push('/admin/users')}
      />
      <KpiCard
        icon="pulse"
        tone="ok"
        label={t('admin.kpi.active')}
        value={compact(users.active7)}
        sub={t('admin.kpi.activeToday', { count: users.active1 })}
      />
      <KpiCard
        icon="tv"
        label={t('admin.kpi.appliances')}
        value={compact(appliances.total)}
        sub={t('admin.kpi.homes', { count: data.homes })}
      />
      <KpiCard
        icon="construct"
        tone={repairs.open ? 'danger' : 'ok'}
        label={t('admin.kpi.openRepairs')}
        value={compact(repairs.open + repairs.inProgress)}
        sub={t('admin.kpi.inProgress', { count: repairs.inProgress })}
      />
      <KpiCard
        icon="alarm"
        tone={tasks.overdue ? 'warn' : 'ok'}
        label={t('admin.kpi.overdue')}
        value={compact(tasks.overdue)}
        sub={t('admin.kpi.ofTasks', { count: tasks.total })}
      />
      <KpiCard
        icon="sparkles"
        tone="violet"
        label={t('admin.kpi.ai')}
        value={compact(ai.requests30)}
        sub={t('admin.kpi.aiToday', { count: ai.requestsToday })}
      />
      <KpiCard
        icon="wallet"
        tone="warn"
        label={t('admin.kpi.aiCost')}
        value={ltr(`$${ai.estimatedCost30.toFixed(2)}`)}
        sub={t('admin.kpi.last30')}
      />
      <KpiCard
        icon="chatbox-ellipses"
        tone={data.feedback.new ? 'danger' : 'ok'}
        label={t('admin.kpi.reports')}
        value={compact(data.feedback.new)}
        sub={t('admin.kpi.reportsTotal', { count: data.feedback.total })}
        onPress={() => router.push('/admin/feedback')}
      />
    </Grid>
  );

  const charts = (
    <Card>
      <CardTitle icon="bar-chart-outline" title={t('admin.activity')} />
      <ChipRow>
        {(['signups', 'aiRequests', 'repairs'] as ChartKey[]).map((key) => (
          <Chip key={key} label={t(`admin.charts.${key}`)} active={chart === key} onPress={() => setChart(key)} />
        ))}
      </ChipRow>
      <BarChart data={data.charts[chart]} color={chartColor} />
    </Card>
  );

  const categories = (
    <Card>
      <CardTitle icon="grid-outline" title={t('admin.byCategory')} />
      {topCategories.length === 0 ? (
        <Text style={styles.muted}>{t('admin.noData')}</Text>
      ) : (
        topCategories.map((c) => (
          <HBar
            key={c.category}
            label={t(`categories.${c.category}`)}
            value={c.count}
            max={topCategories[0].count}
            color={colors.primary}
            icon={<CategoryIcon category={c.category} size={18} color={colors.accent} />}
          />
        ))
      )}
    </Card>
  );

  const repairCard = (
    <Card>
      <CardTitle icon="construct-outline" title={t('admin.repairs')} end={<Text style={styles.endNote}>{ltr(formatShekel(repairs.totalCost))}</Text>} />
      <View style={styles.stack}>
        {repairTotal === 0 ? (
          <View style={[styles.stackPart, { flex: 1, backgroundColor: colors.line }]} />
        ) : (
          <>
            {repairs.open > 0 && <View style={[styles.stackPart, { flex: repairs.open, backgroundColor: colors.dangerSolid }]} />}
            {repairs.inProgress > 0 && <View style={[styles.stackPart, { flex: repairs.inProgress, backgroundColor: colors.warnSolid }]} />}
            {repairs.fixed > 0 && <View style={[styles.stackPart, { flex: repairs.fixed, backgroundColor: colors.okSolid }]} />}
          </>
        )}
      </View>
      <View style={styles.legend}>
        <Legend color={colors.dangerSolid} label={t('repairs.status.OPEN')} value={repairs.open} />
        <Legend color={colors.warnSolid} label={t('repairs.status.IN_PROGRESS')} value={repairs.inProgress} />
        <Legend color={colors.okSolid} label={t('repairs.status.FIXED')} value={repairs.fixed} />
      </View>
    </Card>
  );

  const aiCard = (
    <Card>
      <CardTitle icon="sparkles-outline" title={t('admin.aiTitle')} />
      <Row icon="hardware-chip-outline" label={t('admin.aiModel')} value={ai.model} />
      <Row icon="arrow-down-outline" label={t('admin.tokensIn')} value={compact(ai.inputTokens30)} />
      <Row icon="arrow-up-outline" label={t('admin.tokensOut')} value={compact(ai.outputTokens30)} />
      <Row icon="infinite-outline" label={t('admin.aiAllTime')} value={compact(ai.requestsTotal)} />
      <Text style={styles.note}>{t('admin.costNote')}</Text>
    </Card>
  );

  const systemCard = (
    <Card>
      <CardTitle icon="server-outline" title={t('admin.system')} />
      <Row icon="checkmark-circle" iconColor={colors.ok} label={t('admin.server')} value={t('admin.running')} />
      <Row icon="flash-outline" label={t('admin.database')} value={ltr(`${system.dbMs} ms`)} />
      <Row
        icon={system.aiConfigured ? 'checkmark-circle' : 'close-circle'}
        iconColor={system.aiConfigured ? colors.ok : colors.danger}
        label={t('admin.aiKey')}
        value={system.aiConfigured ? t('admin.on') : t('admin.off')}
      />
      <Row icon="time-outline" label={t('admin.uptime')} value={uptime(system.uptimeSeconds, t)} />
      <Row icon="document-outline" label={t('admin.files')} value={ltr(`${data.documents.total} · ${formatBytes(data.documents.bytes)}`)} />
      <Row icon="logo-nodejs" label="Node" value={system.node} />
    </Card>
  );

  // Things an admin should look at now, most urgent first.
  const attention: { icon: IconName; tone: 'danger' | 'warn' | 'accent'; text: string; onPress?: () => void }[] = [];
  if (data.feedback.new) {
    attention.push({ icon: 'chatbox-ellipses', tone: 'danger', text: t('admin.attn.reports', { count: data.feedback.new }), onPress: () => router.push('/admin/feedback') });
  }
  if (!system.aiConfigured) attention.push({ icon: 'key', tone: 'warn', text: t('admin.attn.aiKey') });
  if (system.dbMs > 800) attention.push({ icon: 'speedometer', tone: 'warn', text: t('admin.attn.slowDb', { ms: system.dbMs }) });
  if (users.disabled) {
    attention.push({ icon: 'ban', tone: 'accent', text: t('admin.attn.disabled', { count: users.disabled }), onPress: () => router.push({ pathname: '/admin/users', params: { filter: 'disabled' } }) });
  }
  if (users.new7) {
    attention.push({ icon: 'person-add', tone: 'accent', text: t('admin.attn.newUsers', { count: users.new7 }), onPress: () => router.push({ pathname: '/admin/users', params: { filter: 'new' } }) });
  }

  const attentionCard = (
    <Card>
      <CardTitle icon="flag-outline" title={t('admin.attn.title')} />
      {attention.length === 0 ? (
        <View style={styles.attnRow}>
          <Icon name="checkmark-circle" size={20} color={colors.ok} />
          <Text style={styles.attnText}>{t('admin.attn.none')}</Text>
        </View>
      ) : (
        attention.map((a) => {
          const fg = { danger: colors.danger, warn: colors.warn, accent: colors.accent }[a.tone];
          const bg = { danger: colors.dangerSoft, warn: colors.warnSoft, accent: colors.accentSoft }[a.tone];
          return (
            <Pressable key={a.text} style={styles.attnRow} onPress={a.onPress} disabled={!a.onPress} accessibilityRole={a.onPress ? 'link' : undefined}>
              <View style={[styles.attnIcon, { backgroundColor: bg }]}>
                <Icon name={a.icon} size={16} color={fg} />
              </View>
              <Text style={styles.attnText}>{a.text}</Text>
              {a.onPress && <Chevron color={colors.text3} />}
            </Pressable>
          );
        })
      )}
    </Card>
  );

  const recentUsersCard = (
    <Card>
      <CardTitle
        icon="person-add-outline"
        title={t('admin.recentUsers')}
        end={
          <Pressable onPress={() => router.push('/admin/users')} accessibilityRole="link" hitSlop={6}>
            <Text style={styles.seeAll}>{t('admin.seeAll')}</Text>
          </Pressable>
        }
      />
      {data.recentUsers.map((u) => (
        <Pressable
          key={u.id}
          style={styles.personRow}
          onPress={() => router.push({ pathname: '/admin/users/[id]', params: { id: u.id } })}
          accessibilityRole="link"
          accessibilityLabel={u.name}
        >
          <Avatar name={u.name} size={34} admin={u.role === 'ADMIN'} />
          <View style={styles.personText}>
            <Text style={[styles.personName, dir]} numberOfLines={1}>
              {u.name}
            </Text>
            <Text style={[styles.personSub, dir]} numberOfLines={1}>
              {u.email}
            </Text>
          </View>
          <Text style={styles.personWhen}>{timeAgo(u.createdAt, t)}</Text>
        </Pressable>
      ))}
    </Card>
  );

  const activityCard = (
    <Card>
      <CardTitle
        icon="list-outline"
        title={t('admin.recentActivity')}
        end={
          <Pressable onPress={() => router.push('/admin/log')} accessibilityRole="link" hitSlop={6}>
            <Text style={styles.seeAll}>{t('admin.seeAll')}</Text>
          </Pressable>
        }
      />
      {data.recentLog.length === 0 ? (
        <Text style={styles.muted}>{t('admin.noHistory')}</Text>
      ) : (
        data.recentLog.map((entry) => (
          <LogRow key={entry.id} entry={entry} onOpenUser={(id) => router.push({ pathname: '/admin/users/[id]', params: { id } })} />
        ))
      )}
    </Card>
  );

  const today = new Date().toLocaleDateString(i18n.language === 'he' ? 'he-IL' : i18n.language === 'ar' ? 'ar' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <Screen wide>
      {header}

      <View style={styles.gap}>
        <View>
          <Text style={styles.hello}>{t('admin.hello', { name: user?.name ?? '' })}</Text>
          <Text style={styles.date}>{t('admin.todayLine', { date: today })}</Text>
        </View>

        <View style={styles.liveBar}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>{t('admin.allRunning')}</Text>
          {updated && (
            <Text style={styles.updated}>
              {t('admin.updatedAt', { time: updated.toTimeString().slice(0, 5) })}
            </Text>
          )}
        </View>

        {kpis}

        {wide ? (
          <View style={styles.columns}>
            <View style={styles.colMain}>
              {charts}
              <View style={styles.columns}>
                <View style={styles.half}>{categories}</View>
                <View style={styles.half}>{repairCard}</View>
              </View>
            </View>
            <View style={styles.colSide}>
              {attentionCard}
              {systemCard}
              {aiCard}
            </View>
          </View>
        ) : (
          <>
            {attentionCard}
            {charts}
            {recentUsersCard}
            {categories}
            {repairCard}
            {activityCard}
            {aiCard}
            {systemCard}
          </>
        )}

        {wide && (
          <View style={styles.columns}>
            <View style={styles.half}>{recentUsersCard}</View>
            <View style={styles.half}>{activityCard}</View>
          </View>
        )}

        {/* Phones have no side menu: the admin's name and log out live here (and in the top bar). */}
        {width < WIDE_SCREEN && user && (
          <View style={styles.meCard}>
            <Avatar name={user.name} size={40} admin />
            <View style={styles.personText}>
              <Text style={[styles.personName, dir]}>{user.name}</Text>
              <Text style={[styles.personSub, dir]}>{user.email}</Text>
            </View>
            <Pressable style={styles.logout} onPress={logout} accessibilityRole="button">
              <Icon name="log-out-outline" size={18} color={colors.danger} />
              <Text style={styles.logoutText}>{t('auth.logout')}</Text>
            </Pressable>
          </View>
        )}
      </View>
    </Screen>
  );
}

function Row({ icon, label, value, iconColor }: { icon: React.ComponentProps<typeof Icon>['name']; label: string; value: string; iconColor?: string }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.row}>
      <Icon name={icon} size={17} color={iconColor ?? colors.text3} />
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function Legend({ color, label, value }: { color: string; label: string; value: number }) {
  const styles = useStyles();
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>
        {label} · {value}
      </Text>
    </View>
  );
}


const useStyles = makeStyles((c) => ({
  gap: { gap: 16 },
  hello: { fontSize: 24, fontWeight: '800', color: c.text, textAlign: 'auto' },
  date: { fontSize: 14, color: c.text2, marginTop: 2, textAlign: 'auto' },
  attnRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  attnIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  attnText: { flex: 1, fontSize: 14, color: c.text, textAlign: 'auto' },
  seeAll: { fontSize: 13, fontWeight: '700', color: c.accent },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  personText: { flex: 1 },
  personName: { fontSize: 14, fontWeight: '700', color: c.text },
  personSub: { fontSize: 12, color: c.text2 },
  personWhen: { fontSize: 12, color: c.text3 },
  meCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 18,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
  },
  logout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.dangerLine,
  },
  logoutText: { fontSize: 14, fontWeight: '700', color: c.danger },
  liveBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: c.okSoft,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  liveDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: c.ok },
  liveText: { flex: 1, fontSize: 14, fontWeight: '700', color: c.okText, textAlign: 'auto' },
  updated: { fontSize: 12, color: c.okText },
  columns: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  colMain: { flex: 2, gap: 16 },
  colSide: { flex: 1, gap: 16 },
  half: { flex: 1 },
  muted: { fontSize: 14, color: c.text2, textAlign: 'auto' },
  endNote: { fontSize: 14, fontWeight: '800', color: c.text },
  stack: { flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', gap: 2 },
  stackPart: { height: 14 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontSize: 13, color: c.textMid },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  rowLabel: { flex: 1, fontSize: 14, color: c.text2, textAlign: 'auto' },
  rowValue: { fontSize: 14, fontWeight: '700', color: c.text, flexShrink: 1 },
  note: { fontSize: 12, color: c.text3, textAlign: 'auto' },
}));
