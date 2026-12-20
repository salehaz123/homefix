import { useCallback, useState } from 'react';
import { Linking, Platform, Pressable, Share, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { Avatar } from '../components/AdminUI';
import { useHome } from '../components/HomeProvider';
import { Icon, type IconName } from '../components/Icon';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import { useToast } from '../components/Toast';
import { Chip, Spinner } from '../components/ui';
import { isRTL } from '../i18n';
import { timeAgo } from '../lib/admin';
import {
  cancelInvite,
  changeRole,
  createInvite,
  HOME_ROLES,
  inviteMessage,
  joinHome,
  removeMember,
  renameHome,
  switchHome,
  whatsappLink,
  type HomeRole,
  type Invite,
  type Member,
} from '../lib/home';
import { todayYmd } from '../lib/schedule';
import { findTemplate } from '../lib/templates';
import { makeStyles, textDir, useColors } from '../theme';

const ROLE_ICON: Record<HomeRole, IconName> = { OWNER: 'ribbon-outline', MEMBER: 'person-outline', VIEWER: 'eye-outline' };

/**
 * Sharing the home with family. Everyone has their own login and sees the same home.
 * The owner makes a one-time code and sends it (WhatsApp); the other person types it here.
 */
export default function HouseholdPage() {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const { token, user } = useAuth();
  const { info, isOwner, refresh } = useHome();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const wide = width >= 1000;
  const dir = textDir(isRTL(i18n.language));

  const [inviteRole, setInviteRole] = useState<HomeRole>('MEMBER');
  const [newInvite, setNewInvite] = useState<Invite | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null); // "remove:<id>" or "leave"
  const [editingName, setEditingName] = useState<string | null>(null);
  const [joined, setJoined] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  /** "Today", "Yesterday" or a date — for records that only know the day. */
  function dayLabel(iso: string): string {
    const days = Math.round((Date.parse(todayYmd()) - Date.parse(iso.slice(0, 10))) / 86_400_000);
    if (days <= 0) return t('household.today');
    if (days === 1) return t('household.yesterday');
    return iso.slice(0, 10);
  }

  async function run(key: string, action: () => Promise<unknown>) {
    setBusy(key);
    try {
      await action();
      await refresh();
    } catch (err) {
      toast.showError(err);
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  }

  if (!info) {
    return (
      <Screen>
        <ScreenHeader title={t('household.title')} root />
        <View style={styles.loader}>
          <Spinner color={colors.accent} />
        </View>
      </Screen>
    );
  }

  const owners = info.members.filter((m) => m.role === 'OWNER').length;
  const canLeave = info.myRole !== 'OWNER' || owners > 1;
  const message = (c: string) => inviteMessage(t('household.inviteMessage', { home: info.home.name }), c);

  async function shareCode(c: string) {
    if (Platform.OS === 'web') {
      try {
        await navigator.clipboard.writeText(message(c));
        toast.show(t('household.copied'));
      } catch {
        toast.show(c);
      }
      return;
    }
    await Share.share({ message: message(c) });
  }

  // ---------- Pieces ----------

  const nameCard = (
    <View style={styles.hero}>
      <View style={styles.heroIcon}>
        <Icon name="home" size={26} color={colors.onPrimary} />
      </View>
      <View style={styles.flex}>
        {editingName !== null ? (
          <View style={styles.row}>
            <TextInput
              style={[styles.input, styles.flex]}
              value={editingName}
              onChangeText={setEditingName}
              autoFocus
              maxLength={60}
              accessibilityLabel={t('household.homeName')}
            />
            <Pressable
              style={styles.smallButton}
              onPress={() => editingName.trim() && run('rename', () => renameHome(token!, editingName.trim())).then(() => setEditingName(null))}
              accessibilityRole="button"
            >
              <Text style={styles.smallButtonText}>{t('common.save')}</Text>
            </Pressable>
          </View>
        ) : (
          <Text style={[styles.heroName, dir]}>{info.home.name === 'My Home' ? t('household.defaultName') : info.home.name}</Text>
        )}
        <Text style={[styles.heroSub, dir]}>
          {t('household.peopleCount', { count: info.members.length })} · {t(`household.roles.${info.myRole}`)}
        </Text>
      </View>
      {isOwner && editingName === null && (
        <Pressable
          style={styles.iconButton}
          onPress={() => setEditingName(info.home.name === 'My Home' ? '' : info.home.name)}
          accessibilityRole="button"
          accessibilityLabel={t('household.rename')}
        >
          <Icon name="create-outline" size={18} color={colors.accent} />
        </Pressable>
      )}
    </View>
  );

  const memberRow = (m: Member) => {
    const me = m.id === user?.id;
    const key = `remove:${m.id}`;
    return (
      <View key={m.id} style={styles.member}>
        <View style={styles.memberTop}>
          <Avatar name={m.name} size={40} />
          <View style={styles.flex}>
            <Text style={[styles.memberName, dir]} numberOfLines={1}>
              {m.name}
              {me ? ` (${t('household.you')})` : ''}
            </Text>
            <Text style={[styles.memberSub, dir]} numberOfLines={1}>
              {m.lastActivityAt ? t('household.lastActivity', { when: timeAgo(m.lastActivityAt, t) }) : m.email}
            </Text>
          </View>
          <View style={[styles.roleBadge, m.role === 'OWNER' && styles.roleOwner]}>
            <Icon name={ROLE_ICON[m.role]} size={13} color={m.role === 'OWNER' ? colors.accent : colors.text2} />
            <Text style={[styles.roleText, m.role === 'OWNER' && styles.roleTextOwner]}>{t(`household.roles.${m.role}`)}</Text>
          </View>
        </View>
        {isOwner && !me && (
          <View style={styles.memberActions}>
            {HOME_ROLES.map((r) => (
              <Chip key={r} label={t(`household.roles.${r}`)} active={m.role === r} onPress={() => run(`role:${m.id}`, () => changeRole(token!, m.id, r))} />
            ))}
            <Pressable
              style={[styles.removeButton, confirm === key && styles.removeConfirm]}
              onPress={() => (confirm === key ? run(key, () => removeMember(token!, m.id)) : setConfirm(key))}
              accessibilityRole="button"
            >
              <Icon name="person-remove-outline" size={15} color={confirm === key ? colors.onPrimary : colors.danger} />
              <Text style={[styles.removeText, confirm === key && styles.removeTextConfirm]}>
                {confirm === key ? t('household.confirmRemove') : t('household.remove')}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  };

  const membersCard = (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{t('household.members')}</Text>
      {info.members.map(memberRow)}
    </View>
  );

  const inviteCard = isOwner ? (
    <View style={[styles.card, styles.inviteCard]}>
      <View style={styles.row}>
        <Icon name="person-add" size={20} color={colors.accent} />
        <Text style={[styles.cardTitle, styles.accentText]}>{t('household.invite')}</Text>
      </View>
      <Text style={[styles.muted, dir]}>{t('household.inviteHelp')}</Text>
      <View style={styles.roleChoice}>
        {HOME_ROLES.map((r) => (
          <Pressable
            key={r}
            style={[styles.roleOption, inviteRole === r && styles.roleOptionActive]}
            onPress={() => setInviteRole(r)}
            accessibilityRole="radio"
            accessibilityState={{ selected: inviteRole === r, checked: inviteRole === r }}
            aria-checked={inviteRole === r}
          >
            <Icon name={ROLE_ICON[r]} size={18} color={inviteRole === r ? colors.accent : colors.text2} />
            <View style={styles.flex}>
              <Text style={[styles.roleOptionTitle, inviteRole === r && styles.accentText]}>{t(`household.roles.${r}`)}</Text>
              <Text style={[styles.roleOptionText, dir]}>{t(`household.roleHelp.${r}`)}</Text>
            </View>
          </Pressable>
        ))}
      </View>
      <Pressable
        style={styles.primaryButton}
        onPress={() => run('invite', async () => setNewInvite(await createInvite(token!, inviteRole)))}
        disabled={busy === 'invite'}
        accessibilityRole="button"
      >
        {busy === 'invite' ? <Spinner color={colors.onPrimary} /> : <Text style={styles.primaryText}>{t('household.makeCode')}</Text>}
      </Pressable>

      {newInvite && (
        <View style={styles.codeBox}>
          <Text style={styles.code} selectable>
            {newInvite.code}
          </Text>
          <Text style={[styles.muted, dir]}>
            {t('household.codeFor', { role: t(`household.roles.${newInvite.role}`) })} · {t('household.validWeek')}
          </Text>
          <View style={styles.row}>
            <Pressable style={[styles.outline, styles.flex]} onPress={() => shareCode(newInvite.code)} accessibilityRole="button">
              <Icon name={Platform.OS === 'web' ? 'copy-outline' : 'share-outline'} size={16} color={colors.accent} />
              <Text style={styles.outlineText}>{Platform.OS === 'web' ? t('household.copy') : t('household.share')}</Text>
            </Pressable>
            <Pressable
              style={[styles.whatsapp, styles.flex]}
              onPress={() => Linking.openURL(whatsappLink(message(newInvite.code)))}
              accessibilityRole="link"
            >
              <Icon name="logo-whatsapp" size={16} color="#fff" />
              <Text style={styles.whatsappText}>WhatsApp</Text>
            </Pressable>
          </View>
        </View>
      )}

      {info.invites.filter((i) => i.code !== newInvite?.code).length > 0 && (
        <>
          <Text style={styles.label}>{t('household.openCodes')}</Text>
          {info.invites
            .filter((i) => i.code !== newInvite?.code)
            .map((i) => (
              <View key={i.code} style={styles.inviteRow}>
                <Text style={styles.inviteCode}>{i.code}</Text>
                <Text style={[styles.muted, styles.flex, dir]}>{t(`household.roles.${i.role}`)}</Text>
                <Pressable
                  onPress={() => run(`cancel:${i.code}`, () => cancelInvite(token!, i.code))}
                  accessibilityRole="button"
                  accessibilityLabel={t('household.cancelCode')}
                >
                  <Icon name="close-circle-outline" size={20} color={colors.text3} />
                </Pressable>
              </View>
            ))}
        </>
      )}
    </View>
  ) : null;

  const activityCard = (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{t('household.activity')}</Text>
      {info.activity.length === 0 ? (
        <Text style={styles.muted}>{t('household.noActivity')}</Text>
      ) : (
        info.activity.slice(0, 8).map((a, i) => {
          const tpl = findTemplate(a.templateKey);
          const title = tpl ? t(`templates.${tpl.key}.title`) : a.title;
          return (
            <Pressable key={i} style={styles.activity} onPress={() => router.push(a.link as never)} accessibilityRole="link">
              <Icon
                name={a.kind === 'TASK_DONE' ? 'checkmark-circle' : 'construct'}
                size={18}
                color={a.kind === 'TASK_DONE' ? colors.ok : colors.warn}
              />
              <Text style={[styles.activityText, dir]} numberOfLines={2}>
                <Text style={styles.bold}>{a.by?.name ?? t('household.someone')}</Text>{' '}
                {a.kind === 'TASK_DONE' ? t('household.did') : t('household.reported')} {title}
              </Text>
              <Text style={styles.when}>{a.exact ? timeAgo(a.at, t) : dayLabel(a.at)}</Text>
            </Pressable>
          );
        })
      )}
    </View>
  );

  const joinCard = (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{t('household.join')}</Text>
      <Text style={[styles.muted, dir]}>{t('household.joinHelp')}</Text>
      <View style={styles.row}>
        <TextInput
          style={[styles.input, styles.flex, styles.codeInput]}
          value={code}
          onChangeText={(v) => setCode(v.toUpperCase())}
          placeholder="HF-XXXXXX"
          placeholderTextColor={colors.text3}
          autoCapitalize="characters"
          autoCorrect={false}
          accessibilityLabel={t('household.codeLabel')}
        />
        <Pressable
          style={styles.smallButton}
          onPress={() =>
            code.trim() &&
            run('join', async () => {
              const home = await joinHome(token!, code.trim());
              setCode('');
              setJoined(home.name);
            })
          }
          disabled={busy === 'join'}
          accessibilityRole="button"
        >
          {busy === 'join' ? <Spinner color={colors.onPrimary} /> : <Text style={styles.smallButtonText}>{t('household.joinButton')}</Text>}
        </Pressable>
      </View>
      {joined && (
        <Text style={[styles.success, dir]}>
          {t('household.joined', { home: joined === 'My Home' ? t('household.defaultName') : joined })}
        </Text>
      )}
    </View>
  );

  const homesCard =
    info.homes.length > 1 ? (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t('household.myHomes')}</Text>
        {info.homes.map((h) => (
          <Pressable
            key={h.id}
            style={[styles.homeRow, h.active && styles.homeRowActive]}
            onPress={() => !h.active && run(`switch:${h.id}`, () => switchHome(token!, h.id))}
            accessibilityRole="radio"
            accessibilityState={{ selected: h.active, checked: h.active }}
            aria-checked={h.active}
          >
            <Icon name={h.active ? 'radio-button-on' : 'radio-button-off'} size={20} color={h.active ? colors.accent : colors.text3} />
            <View style={styles.flex}>
              <Text style={[styles.memberName, dir]}>{h.name === 'My Home' ? t('household.defaultName') : h.name}</Text>
              <Text style={[styles.memberSub, dir]}>
                {t('household.peopleCount', { count: h.members })} · {t(`household.roles.${h.role}`)}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>
    ) : null;

  const leaveButton =
    info.members.length > 1 && canLeave ? (
      <Pressable
        style={[styles.leave, confirm === 'leave' && styles.removeConfirm]}
        onPress={() => (confirm === 'leave' ? run('leave', () => removeMember(token!, user!.id)) : setConfirm('leave'))}
        accessibilityRole="button"
      >
        <Icon name="exit-outline" size={18} color={confirm === 'leave' ? colors.onPrimary : colors.danger} />
        <Text style={[styles.removeText, confirm === 'leave' && styles.removeTextConfirm]}>
          {confirm === 'leave' ? t('household.confirmLeave') : t('household.leave')}
        </Text>
      </Pressable>
    ) : null;

  return (
    <Screen wide>
      <ScreenHeader title={t('household.title')} root />
      {wide ? (
        <View style={styles.columns}>
          <View style={styles.mainCol}>
            {nameCard}
            {membersCard}
            {activityCard}
          </View>
          <View style={styles.sideCol}>
            {inviteCard}
            {joinCard}
            {homesCard}
            {leaveButton}
          </View>
        </View>
      ) : (
        <View style={styles.stack}>
          {nameCard}
          {membersCard}
          {inviteCard}
          {activityCard}
          {joinCard}
          {homesCard}
          {leaveButton}
        </View>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((c) => ({
  loader: { marginTop: 40, alignItems: 'center' },
  flex: { flex: 1 },
  stack: { gap: 14 },
  columns: { flexDirection: 'row', gap: 18, alignItems: 'flex-start' },
  mainCol: { flex: 3, gap: 14 },
  sideCol: { flex: 2, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18, backgroundColor: c.accentSoft, borderWidth: 1, borderColor: c.accentLine },
  heroIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' },
  heroName: { fontSize: 19, fontWeight: '800', color: c.text },
  heroSub: { fontSize: 13.5, color: c.textMid, marginTop: 2 },
  iconButton: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.card, borderWidth: 1, borderColor: c.accentLine },
  card: { backgroundColor: c.card, borderRadius: 18, padding: 16, gap: 10, borderWidth: 1, borderColor: c.line },
  inviteCard: { borderColor: c.accentLine },
  cardTitle: { fontSize: 16, fontWeight: '800', color: c.text, textAlign: 'auto' },
  accentText: { color: c.accent },
  muted: { fontSize: 13.5, color: c.text2, lineHeight: 19 },
  label: { fontSize: 13, fontWeight: '700', color: c.textMid, marginTop: 4, textAlign: 'auto' },
  bold: { fontWeight: '800', color: c.text },
  member: { gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.line },
  memberTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  memberName: { fontSize: 15, fontWeight: '700', color: c.text },
  memberSub: { fontSize: 12.5, color: c.text2, marginTop: 1 },
  memberActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  roleBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, backgroundColor: c.card2, borderWidth: 1, borderColor: c.line },
  roleOwner: { backgroundColor: c.accentSoft, borderColor: c.accentLine },
  roleText: { fontSize: 12, fontWeight: '700', color: c.text2 },
  roleTextOwner: { color: c.accent },
  removeButton: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: c.dangerLine },
  removeConfirm: { backgroundColor: c.dangerSolid, borderColor: c.dangerSolid },
  removeText: { fontSize: 13, fontWeight: '700', color: c.danger },
  removeTextConfirm: { color: c.onPrimary },
  roleChoice: { gap: 6 },
  roleOption: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.card },
  roleOptionActive: { borderColor: c.accent, backgroundColor: c.accentSoft },
  roleOptionTitle: { fontSize: 14, fontWeight: '800', color: c.text },
  roleOptionText: { fontSize: 12.5, color: c.text2 },
  primaryButton: { backgroundColor: c.primary, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  primaryText: { color: c.onPrimary, fontSize: 15, fontWeight: '700' },
  codeBox: { backgroundColor: c.card2, borderRadius: 14, padding: 14, gap: 8, alignItems: 'stretch', borderWidth: 1, borderColor: c.line },
  code: { fontSize: 28, fontWeight: '800', letterSpacing: 3, color: c.text, textAlign: 'center', writingDirection: 'ltr' },
  outline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 10, paddingVertical: 10, borderWidth: 1, borderColor: c.accentLine, backgroundColor: c.card },
  outlineText: { color: c.accent, fontWeight: '700', fontSize: 14 },
  whatsapp: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 10, paddingVertical: 10, backgroundColor: '#1f9d55' },
  whatsappText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  inviteRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  inviteCode: { fontSize: 14, fontWeight: '800', color: c.text, writingDirection: 'ltr', letterSpacing: 1 },
  activity: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  activityText: { flex: 1, fontSize: 13.5, color: c.textMid, lineHeight: 19 },
  when: { fontSize: 12, color: c.text3 },
  input: { borderWidth: 1, borderColor: c.line2, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: c.text, backgroundColor: c.card2 },
  codeInput: { writingDirection: 'ltr', textAlign: 'left', letterSpacing: 1.5, fontWeight: '700' },
  smallButton: { backgroundColor: c.primary, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 11, alignItems: 'center', justifyContent: 'center', minWidth: 70 },
  smallButtonText: { color: c.onPrimary, fontWeight: '700', fontSize: 14 },
  success: { color: c.okText, fontSize: 14, fontWeight: '700' },
  homeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: c.line },
  homeRowActive: { borderColor: c.accent, backgroundColor: c.accentSoft },
  leave: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: c.dangerLine },
}));

