import { useCallback, useState } from 'react';
import { Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../auth/AuthContext';
import { Icon, type IconName } from '../../components/Icon';
import Pill, { type Tone } from '../../components/Pill';
import Screen from '../../components/Screen';
import ScreenHeader from '../../components/ScreenHeader';
import { Chip, ChipRow, EmptyState, Grid, LoadError, SkeletonList, Spinner } from '../../components/ui';
import { changeFeedback, listFeedback, timeAgo, type FeedbackItem, type FeedbackKind, type FeedbackStatus } from '../../lib/admin';
import { makeStyles, useColors } from '../../theme';
import { useToast } from '../../components/Toast';

const STATUSES: FeedbackStatus[] = ['NEW', 'IN_PROGRESS', 'DONE'];
const STATUS_TONE: Record<FeedbackStatus, Tone> = { NEW: 'danger', IN_PROGRESS: 'warn', DONE: 'ok' };
const STATUS_ICON: Record<FeedbackStatus, IconName> = { NEW: 'mail-unread', IN_PROGRESS: 'time', DONE: 'checkmark-circle' };
const KIND_ICON: Record<FeedbackKind, IconName> = { BUG: 'bug-outline', IDEA: 'bulb-outline', OTHER: 'chatbubble-outline' };

/** Reports sent from the app ("something doesn't work", "an idea"): read them and mark them handled. */
export default function AdminFeedback() {
  const styles = useStyles();
  const { t } = useTranslation();
  const { token } = useAuth();
  const { width } = useWindowDimensions();
  const [filter, setFilter] = useState<FeedbackStatus | 'ALL'>('NEW');
  const [items, setItems] = useState<FeedbackItem[] | null>(null);
  const [counts, setCounts] = useState<Record<FeedbackStatus, number>>({ NEW: 0, IN_PROGRESS: 0, DONE: 0 });
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    setError(false);
    listFeedback(token!, filter)
      .then((r) => {
        setItems(r.feedback);
        setCounts(r.counts);
      })
      .catch(() => setError(true));
  }, [token, filter]);

  useFocusEffect(load);

  const replace = (updated: FeedbackItem) => {
    setItems((list) => (list ?? []).map((f) => (f.id === updated.id ? updated : f)));
    load();
  };

  return (
    <Screen wide>
      <ScreenHeader title={t('admin.tabs.feedback')} root />

      <View style={styles.gap}>
        <ChipRow>
          {STATUSES.map((s) => (
            <Chip key={s} icon={STATUS_ICON[s]} label={`${t(`admin.statuses.${s}`)} · ${counts[s]}`} active={filter === s} onPress={() => setFilter(s)} />
          ))}
          <Chip label={t('admin.filters.all')} active={filter === 'ALL'} onPress={() => setFilter('ALL')} />
        </ChipRow>

        {error ? (
          <LoadError onRetry={load} />
        ) : !items ? (
          <SkeletonList count={3} />
        ) : items.length === 0 ? (
          <EmptyState icon="checkmark-done-outline" title={t('admin.inboxEmptyTitle')} text={t('admin.inboxEmpty')} />
        ) : (
          <Grid columns={width >= 1000 ? 2 : 1}>
            {items.map((f) => (
              <FeedbackCard key={f.id} item={f} onChanged={replace} />
            ))}
          </Grid>
        )}
      </View>
    </Screen>
  );
}

function FeedbackCard({ item: f, onChanged }: { item: FeedbackItem; onChanged: (f: FeedbackItem) => void }) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const { token } = useAuth();
  const toast = useToast();
  const [note, setNote] = useState(f.adminNote ?? '');
  const [busy, setBusy] = useState<string | null>(null);

  async function change(key: string, update: { status?: FeedbackStatus; adminNote?: string | null }) {
    setBusy(key);
    try {
      onChanged(await changeFeedback(token!, f.id, update));
    } catch (err) {
      toast.showError(err);
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={[styles.card, f.status === 'NEW' && styles.cardNew]}>
      <View style={styles.top}>
        <View style={styles.kind}>
          <Icon name={KIND_ICON[f.kind]} size={18} color={colors.accent} />
        </View>
        <Text style={styles.kindText}>{t(`admin.kinds.${f.kind}`)}</Text>
        <Pill label={t(`admin.statuses.${f.status}`)} tone={STATUS_TONE[f.status]} icon={STATUS_ICON[f.status]} />
      </View>

      <Text style={styles.message}>{f.message}</Text>

      <View style={styles.meta}>
        {f.user ? (
          <Pressable
            style={styles.metaItem}
            onPress={() => router.push({ pathname: '/admin/users/[id]', params: { id: f.user!.id } })}
            accessibilityRole="link"
          >
            <Icon name="person-outline" size={13} color={colors.accent} />
            <Text style={[styles.metaText, styles.link]}>{f.user.name}</Text>
          </Pressable>
        ) : (
          <View style={styles.metaItem}>
            <Icon name="person-outline" size={13} color={colors.text2} />
            <Text style={styles.metaText}>{t('admin.deletedUser')}</Text>
          </View>
        )}
        {f.page ? (
          <View style={styles.metaItem}>
            <Icon name="navigate-outline" size={13} color={colors.text2} />
            <Text style={styles.metaText}>{f.page}</Text>
          </View>
        ) : null}
        {f.platform ? (
          <View style={styles.metaItem}>
            <Icon name={f.platform === 'web' ? 'desktop-outline' : 'phone-portrait-outline'} size={13} color={colors.text2} />
            <Text style={styles.metaText}>{f.platform}</Text>
          </View>
        ) : null}
        <View style={styles.metaItem}>
          <Icon name="time-outline" size={13} color={colors.text2} />
          <Text style={styles.metaText}>{timeAgo(f.createdAt, t)}</Text>
        </View>
      </View>

      <View style={styles.statusRow}>
        {STATUSES.map((s) => (
          <Pressable
            key={s}
            style={[styles.statusButton, f.status === s && styles.statusActive]}
            onPress={() => f.status !== s && change(s, { status: s })}
            disabled={Boolean(busy)}
            accessibilityRole="radio"
            accessibilityState={{ checked: f.status === s }}
            aria-checked={f.status === s}
          >
            {busy === s ? (
              <Spinner />
            ) : (
              <Text style={[styles.statusText, f.status === s && styles.statusTextActive]}>{t(`admin.statuses.${s}`)}</Text>
            )}
          </Pressable>
        ))}
      </View>

      <View style={styles.noteRow}>
        <TextInput
          style={styles.note}
          value={note}
          onChangeText={setNote}
          placeholder={t('admin.notePlaceholder')}
          placeholderTextColor={colors.text3}
          accessibilityLabel={t('admin.notePlaceholder')}
        />
        {note !== (f.adminNote ?? '') && (
          <Pressable style={styles.save} onPress={() => change('note', { adminNote: note.trim() || null })} accessibilityRole="button">
            {busy === 'note' ? <Spinner color={colors.onPrimary} /> : <Text style={styles.saveText}>{t('common.save')}</Text>}
          </Pressable>
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  gap: { gap: 14 },
  card: { backgroundColor: c.card, borderRadius: 18, borderWidth: 1, borderColor: c.line, padding: 14, gap: 10 },
  cardNew: { borderColor: c.accentLine },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kind: { width: 34, height: 34, borderRadius: 11, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  kindText: { flex: 1, fontSize: 14, fontWeight: '700', color: c.text, textAlign: 'auto' },
  message: { fontSize: 15, color: c.text, lineHeight: 22 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 12, color: c.text2 },
  link: { color: c.accent, fontWeight: '700' },
  statusRow: { flexDirection: 'row', gap: 6 },
  statusButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.card2,
    minHeight: 36,
  },
  statusActive: { backgroundColor: c.primary, borderColor: c.primary },
  statusText: { fontSize: 13, fontWeight: '600', color: c.textMid },
  statusTextActive: { color: c.onPrimary, fontWeight: '700' },
  noteRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  note: {
    flex: 1,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: c.text,
    backgroundColor: c.card2,
    textAlign: 'auto',
  },
  save: { backgroundColor: c.primary, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, minWidth: 64, alignItems: 'center' },
  saveText: { color: c.onPrimary, fontWeight: '700', fontSize: 14 },
}));
