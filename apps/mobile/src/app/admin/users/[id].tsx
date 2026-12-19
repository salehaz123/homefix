import { useCallback, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../../auth/AuthContext';
import { Avatar, KpiCard, LogRow } from '../../../components/AdminUI';
import { Icon, type IconName } from '../../../components/Icon';
import Pill from '../../../components/Pill';
import Screen from '../../../components/Screen';
import ScreenHeader from '../../../components/ScreenHeader';
import { Card, CardTitle, Grid, LoadError, Skeleton, Spinner } from '../../../components/ui';
import { isRTL, LANGUAGES } from '../../../i18n';
import { changeUser, deleteUser, formatBytes, getUser, timeAgo, type UserDetails } from '../../../lib/admin';
import { ApiError } from '../../../lib/api';
import { makeStyles, textDir, useColors } from '../../../theme';

/** One account: its numbers (never what's inside the home), and what an admin can do with it. */
export default function AdminUserPage() {
  const styles = useStyles();
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const { token } = useAuth();
  const { width } = useWindowDimensions();
  const [user, setUser] = useState<UserDetails | null>(null);
  const [error, setError] = useState<'notFound' | 'load' | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionError, setActionError] = useState('');

  const load = useCallback(() => {
    setError(null);
    getUser(token!, id)
      .then(setUser)
      .catch((e) => setError(e instanceof ApiError && e.status === 404 ? 'notFound' : 'load'));
  }, [token, id]);

  useFocusEffect(load);

  async function run(key: string, action: () => Promise<unknown>) {
    setBusy(key);
    setActionError('');
    try {
      await action();
      load();
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'SERVER_ERROR';
      setActionError(t(`admin.errors.${code}`, { defaultValue: t('auth.errors.SERVER_ERROR') }));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy('delete');
    try {
      await deleteUser(token!, id);
      router.replace('/admin/users');
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'SERVER_ERROR';
      setActionError(t(`admin.errors.${code}`, { defaultValue: t('auth.errors.SERVER_ERROR') }));
      setBusy(null);
    }
  }

  if (error) {
    return (
      <Screen wide>
        <ScreenHeader title={t('admin.tabs.users')} parent="/admin/users" />
        {error === 'notFound' ? <Text style={styles.muted}>{t('admin.userNotFound')}</Text> : <LoadError onRetry={load} />}
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen wide>
        <ScreenHeader title={t('admin.tabs.users')} parent="/admin/users" />
        <View style={styles.gap}>
          <Skeleton height={120} radius={18} />
          <Skeleton height={200} radius={18} />
        </View>
      </Screen>
    );
  }

  const dir = textDir(isRTL(i18n.language));
  const c = user.counts;
  const isAdmin = user.role === 'ADMIN';
  const disabled = Boolean(user.disabledAt);
  const language = LANGUAGES.find((l) => l.code === user.language)?.label ?? user.language;
  const wide = width >= 1000;

  const profile = (
    <Card>
      <View style={styles.profile}>
        <Avatar name={user.name} size={64} admin={isAdmin} />
        <View style={styles.profileText}>
          <Text style={[styles.name, dir]}>{user.name}</Text>
          <Text style={[styles.email, dir]} selectable>
            {user.email}
          </Text>
          <View style={styles.pills}>
            {isAdmin && <Pill label={t('admin.admin')} tone="accent" icon="shield-checkmark" />}
            {disabled && <Pill label={t('admin.disabled')} tone="danger" icon="ban" />}
            {!disabled && <Pill label={t('admin.activeAccount')} tone="ok" icon="checkmark-circle" />}
            {user.isYou && <Pill label={t('admin.you')} tone="info" icon="person" />}
          </View>
        </View>
      </View>
      <InfoRow icon="calendar-outline" label={t('admin.joined')} value={`${user.createdAt.slice(0, 10)} · ${timeAgo(user.createdAt, t)}`} />
      <InfoRow icon="pulse-outline" label={t('admin.lastActive')} value={timeAgo(user.lastActiveAt, t)} />
      <InfoRow icon="language-outline" label={t('language.label')} value={language} />
      {disabled && <InfoRow icon="ban-outline" label={t('admin.disabledSince')} value={user.disabledAt!.slice(0, 10)} />}
    </Card>
  );

  const numbers = (
    <View style={styles.gap}>
      <Text style={styles.section}>{t('admin.theirNumbers')}</Text>
      <Grid columns={width >= 700 ? 4 : 2}>
        <KpiCard icon="tv" label={t('admin.kpi.appliances')} value={String(c.appliances)} sub={t('admin.rooms', { count: c.rooms })} />
        <KpiCard icon="calendar" tone={c.overdue ? 'warn' : 'ok'} label={t('admin.tasks')} value={String(c.tasks)} sub={t('admin.overdueCount', { count: c.overdue })} />
        <KpiCard icon="construct" tone={c.openRepairs ? 'danger' : 'ok'} label={t('admin.repairs')} value={String(c.repairs)} sub={t('admin.openCount', { count: c.openRepairs })} />
        <KpiCard icon="sparkles" tone="violet" label={t('admin.kpi.ai')} value={String(c.aiRequests)} sub={t('admin.kpi.last30Count', { count: c.aiRequests30 })} />
        <KpiCard icon="document" label={t('admin.files')} value={String(c.documents)} sub={formatBytes(c.documentBytes)} />
        <KpiCard icon="moon" tone="violet" label={t('tabs.nightCheck')} value={String(c.nightChecks)} />
        <KpiCard icon="chatbubbles" label={t('admin.chatMessages')} value={String(c.chatMessages)} />
        <KpiCard icon="home" label={t('admin.homes')} value={String(c.homes)} />
      </Grid>
      <View style={styles.privacy}>
        <Icon name="lock-closed-outline" size={15} color={colors.text2} />
        <Text style={styles.privacyText}>{t('admin.privacyNote')}</Text>
      </View>
    </View>
  );

  const actions = (
    <Card>
      <CardTitle icon="settings-outline" title={t('admin.actions')} />
      {user.isYou ? (
        <Text style={styles.muted}>{t('admin.cannotChangeSelf')}</Text>
      ) : (
        <>
          <ActionButton
            icon={isAdmin ? 'shield-outline' : 'shield-checkmark-outline'}
            label={isAdmin ? t('admin.removeAdmin') : t('admin.makeAdmin')}
            hint={isAdmin ? t('admin.removeAdminHint') : t('admin.makeAdminHint')}
            busy={busy === 'role'}
            onPress={() => run('role', () => changeUser(token!, id, { role: isAdmin ? 'USER' : 'ADMIN' }))}
          />
          <ActionButton
            icon={disabled ? 'play-circle-outline' : 'ban-outline'}
            label={disabled ? t('admin.enable') : t('admin.disable')}
            hint={disabled ? t('admin.enableHint') : t('admin.disableHint')}
            tone={disabled ? 'ok' : 'warn'}
            busy={busy === 'disable'}
            onPress={() => run('disable', () => changeUser(token!, id, { disabled: !disabled }))}
          />
          <ActionButton
            icon="trash-outline"
            label={confirmDelete ? t('admin.confirmDelete') : t('admin.deleteUser')}
            hint={t('admin.deleteHint')}
            tone="danger"
            strong={confirmDelete}
            busy={busy === 'delete'}
            onPress={remove}
          />
          {confirmDelete && (
            <Pressable onPress={() => setConfirmDelete(false)} accessibilityRole="button" style={styles.cancel}>
              <Text style={styles.cancelText}>{t('admin.cancel')}</Text>
            </Pressable>
          )}
        </>
      )}
      {actionError ? <Text style={styles.error}>{actionError}</Text> : null}
    </Card>
  );

  const reports = user.feedback.length > 0 && (
    <Card>
      <CardTitle icon="chatbox-ellipses-outline" title={t('admin.theirReports')} />
      {user.feedback.map((f) => (
        <View key={f.id} style={styles.report}>
          <Text style={styles.reportText} numberOfLines={3}>
            {f.message}
          </Text>
          <Text style={styles.reportMeta}>
            {t(`admin.kinds.${f.kind}`)} · {t(`admin.statuses.${f.status}`)} · {timeAgo(f.createdAt, t)}
          </Text>
        </View>
      ))}
    </Card>
  );

  const history = (
    <Card>
      <CardTitle icon="list-outline" title={t('admin.historyTitle')} />
      {user.log.length === 0 ? <Text style={styles.muted}>{t('admin.noHistory')}</Text> : user.log.map((l) => <LogRow key={l.id} entry={l} />)}
    </Card>
  );

  return (
    <Screen wide>
      <ScreenHeader title={user.name} parent="/admin/users" />
      {wide ? (
        <View style={styles.columns}>
          <View style={styles.colMain}>
            {profile}
            {numbers}
            {reports}
          </View>
          <View style={styles.colSide}>
            {actions}
            {history}
          </View>
        </View>
      ) : (
        <View style={styles.gap}>
          {profile}
          {actions}
          {numbers}
          {reports}
          {history}
        </View>
      )}
    </Screen>
  );
}

function InfoRow({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.row}>
      <Icon name={icon} size={17} color={colors.text3} />
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

function ActionButton({
  icon,
  label,
  hint,
  onPress,
  busy,
  tone = 'accent',
  strong = false,
}: {
  icon: IconName;
  label: string;
  hint: string;
  onPress: () => void;
  busy: boolean;
  tone?: 'accent' | 'ok' | 'warn' | 'danger';
  strong?: boolean;
}) {
  const styles = useStyles();
  const c = useColors();
  const fg = { accent: c.accent, ok: c.ok, warn: c.warn, danger: c.danger }[tone];
  return (
    <Pressable
      style={({ pressed }) => [styles.action, strong && { backgroundColor: c.dangerSolid, borderColor: c.dangerSolid }, pressed && { opacity: 0.8 }]}
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
    >
      {busy ? <Spinner color={fg} /> : <Icon name={icon} size={22} color={strong ? c.onPrimary : fg} />}
      <View style={styles.actionText}>
        <Text style={[styles.actionLabel, { color: strong ? c.onPrimary : fg }]}>{label}</Text>
        <Text style={[styles.actionHint, strong && { color: c.onPrimary }]}>{hint}</Text>
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  gap: { gap: 14 },
  columns: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  colMain: { flex: 3, gap: 16 },
  colSide: { flex: 2, gap: 16 },
  muted: { fontSize: 14, color: c.text2, textAlign: 'auto' },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 4 },
  profileText: { flex: 1, gap: 4 },
  name: { fontSize: 20, fontWeight: '800', color: c.text },
  email: { fontSize: 14, color: c.text2 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 10 },
  rowLabel: { flex: 1, fontSize: 14, color: c.text2, textAlign: 'auto' },
  rowValue: { fontSize: 14, fontWeight: '600', color: c.text },
  section: { fontSize: 16, fontWeight: '800', color: c.text, textAlign: 'auto' },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  privacyText: { flex: 1, fontSize: 12, color: c.text2, textAlign: 'auto' },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.card2,
  },
  actionText: { flex: 1, gap: 2 },
  actionLabel: { fontSize: 15, fontWeight: '700', textAlign: 'auto' },
  actionHint: { fontSize: 12, color: c.text2, textAlign: 'auto' },
  cancel: { alignSelf: 'center', padding: 6 },
  cancelText: { fontSize: 14, color: c.text2, fontWeight: '600' },
  error: { fontSize: 14, color: c.danger, textAlign: 'auto' },
  report: { gap: 3, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 10 },
  reportText: { fontSize: 14, color: c.text },
  reportMeta: { fontSize: 12, color: c.text2, textAlign: 'auto' },
}));
