import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import type { Health } from '../lib/health';
import type { TodayItem } from '../lib/health';
import type { Room } from '../lib/rooms';
import { taskTitle } from '../lib/tasks';
import { isRTL } from '../i18n';
import { makeStyles, textDir, useColors, useStatusColors } from '../theme';
import { CategoryIcon, Icon, ThingIcon } from './Icon';

// The pieces of the home page. Kept here so the page itself reads like a table of contents.

/** "What happened at home?": opens the assistant. The chips send a ready question. */
export function AskBox() {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const chips = ['acDripping', 'breaker', 'washerDrain'] as const;
  return (
    <View style={styles.gap8}>
      <Pressable
        style={styles.ask}
        onPress={() => router.push('/assistant')}
        accessibilityRole="button"
        accessibilityLabel={t('dash.askPlaceholder')}
      >
        <Icon name="sparkles-outline" size={20} color={colors.accent} />
        <Text style={styles.askText}>{t('dash.askPlaceholder')}</Text>
        <Icon name="camera-outline" size={21} color={colors.text2} />
        <View style={styles.mic}>
          <Icon name="mic" size={18} color={colors.onPrimary} />
        </View>
      </Pressable>
      <View style={styles.chips}>
        {chips.map((key) => (
          <Pressable
            key={key}
            style={styles.chip}
            onPress={() => router.push({ pathname: '/assistant', params: { q: t(`assistant.starters.${key}`) } })}
            accessibilityRole="button"
          >
            <Text style={styles.chipText} numberOfLines={1}>
              {t(`assistant.starters.${key}`)}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const HEALTH_COLOR = { excellent: '#0F9D74', good: '#0E8F6A', attention: '#B45309', poor: '#B91C1C' };

/** The home's score out of 100, with what is pulling it down. */
export function HealthCard({ health }: { health: Health }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const parts = [
    health.overdue ? t('dash.health.overdue', { count: health.overdue }) : null,
    health.openRepairs ? t('dash.health.openRepairs', { count: health.openRepairs }) : null,
    health.expiring ? t('dash.health.expiring', { count: health.expiring }) : null,
  ].filter(Boolean);
  const bg = HEALTH_COLOR[health.level];
  return (
    <View style={[styles.health, { backgroundColor: bg }]} accessibilityLabel={`${t('dash.health.title')}: ${health.score}/100`}>
      <View style={styles.ring}>
        <Text style={styles.ringNum}>{health.score}</Text>
        <Text style={styles.ringOf}>/100</Text>
      </View>
      <View style={styles.flex}>
        <Text style={styles.healthTitle}>{t(`dash.health.${health.level}`)}</Text>
        <Text style={styles.healthText}>{parts.length ? parts.join(' · ') : t('dash.health.allGood')}</Text>
        <View style={styles.bar}>
          <View style={[styles.barFill, { width: `${health.score}%` }]} />
        </View>
      </View>
    </View>
  );
}

/** One line of "Today": what it is, why it's here, and where it leads. */
export function TodayRow({ item, onDone }: { item: TodayItem; onDone?: (taskId: string) => void }) {
  const statusColors = useStatusColors();
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const dir = textDir(isRTL(i18n.language));
  let icon: string, title: string, sub: string, tone: 'alert' | 'warn', href: Parameters<typeof router.push>[0];
  if (item.kind === 'task') {
    tone = item.urgency === 'overdue' ? 'alert' : 'warn';
    icon = item.task.appliance ? '' : 'calendar-check-outline';
    title = taskTitle(item.task, t);
    sub =
      item.urgency === 'overdue'
        ? item.days === 1
          ? t('maintenance.due.overdueOne')
          : t('maintenance.due.overdue', { days: item.days })
        : item.urgency === 'today'
          ? t('maintenance.due.today')
          : item.days === 1
            ? t('maintenance.due.tomorrow')
            : t('maintenance.due.soon', { days: item.days });
    if (item.task.appliance) sub += ` · ${item.task.appliance.name}`;
    href = { pathname: '/maintenance/[id]', params: { id: item.task.id } };
  } else if (item.kind === 'repair') {
    tone = 'alert';
    icon = 'wrench-outline';
    title = item.repair.title;
    sub = `${t('dash.openFault')} · ${item.repair.appliance.name}`;
    href = { pathname: '/repairs/[id]', params: { id: item.repair.id } };
  } else {
    tone = 'warn';
    icon = 'shield-half-full';
    title = item.appliance.name;
    sub =
      item.days === 0
        ? t('warranty.endsToday')
        : item.days === 1
          ? t('warranty.endsTomorrow')
          : t('warranty.expiring', { days: item.days });
    href = { pathname: '/appliances/[id]', params: { id: item.appliance.id } };
  }
  const c = statusColors[tone];
  return (
    <Pressable style={styles.row} onPress={() => router.push(href)} accessibilityRole="link">
      <View style={[styles.rowIcon, { backgroundColor: c.bg }]}>
        {item.kind === 'task' && item.task.appliance ? (
          <CategoryIcon category={item.task.appliance.category} size={21} color={c.fg} />
        ) : (
          <ThingIcon name={icon} size={21} color={c.fg} />
        )}
      </View>
      <View style={styles.flex}>
        <Text style={[styles.rowTitle, dir]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.rowSub, dir, { color: c.fg }]} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      {item.kind === 'task' && onDone && (
        <Pressable
          onPress={() => onDone(item.task.id)}
          style={styles.done}
          accessibilityRole="button"
          accessibilityLabel={`${t('maintenance.markDone')}: ${title}`}
          hitSlop={8}
        >
          <Icon name="checkmark-circle-outline" size={26} color={colors.text2} />
        </Pressable>
      )}
    </Pressable>
  );
}

/** A room tile, colored by how it's doing. */
export function RoomTile({ room }: { room: Room }) {
  const statusColors = useStatusColors();
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const dir = textDir(isRTL(i18n.language));
  const c = statusColors[room.status];
  const name = room.key ? room.name : t('dash.noRoom');
  return (
    <Pressable
      style={[styles.room, room.status !== 'ok' && { backgroundColor: c.bg, borderColor: c.line }]}
      onPress={() => router.push({ pathname: '/rooms/[room]', params: { room: room.key || '-' } })}
      accessibilityRole="link"
      accessibilityLabel={`${name}: ${t(`dash.roomStatus.${room.status}`)}`}
    >
      <View style={[styles.dot, { backgroundColor: c.fg }]} />
      <ThingIcon name={room.icon} size={26} color={room.status === 'ok' ? colors.accent : c.fg} />
      <Text style={[styles.roomName, dir]} numberOfLines={1}>
        {name}
      </Text>
      <Text style={styles.roomSub} numberOfLines={1}>
        {t('dash.roomCount', { count: room.appliances.length })}
      </Text>
    </Pressable>
  );
}

export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.sec}>
      <Text style={styles.secTitle}>{title}</Text>
      {action && (
        <Pressable onPress={onAction} accessibilityRole="link" hitSlop={8}>
          <Text style={styles.secAction}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  flex: { flex: 1, gap: 2 },
  gap8: { gap: 8 },
  ask: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: c.card,
    borderWidth: 1.5,
    borderColor: c.accent,
    borderRadius: 22,
    paddingVertical: 8,
    paddingStart: 14,
    paddingEnd: 8,
  },
  askText: { flex: 1, fontSize: 15, color: c.text2, textAlign: 'auto' },
  mic: { width: 38, height: 38, borderRadius: 19, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { backgroundColor: c.chip, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6, maxWidth: '100%' },
  chipText: { fontSize: 13, color: c.text },
  health: { borderRadius: 20, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14 },
  ring: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 5,
    borderColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringNum: { color: c.onPrimary, fontSize: 24, fontWeight: '800', lineHeight: 26 },
  ringOf: { color: 'rgba(255,255,255,0.85)', fontSize: 11 },
  healthTitle: { color: c.onPrimary, fontSize: 17, fontWeight: '700', textAlign: 'auto' },
  healthText: { color: 'rgba(255,255,255,0.92)', fontSize: 13, textAlign: 'auto' },
  bar: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.3)', marginTop: 6, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3, backgroundColor: c.card },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 16,
    padding: 12,
  },
  rowIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 15, fontWeight: '600', color: c.text, textAlign: 'auto' },
  rowSub: { fontSize: 13, textAlign: 'auto' },
  done: { padding: 2 },
  room: {
    width: '31.5%',
    minWidth: 96,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 16,
    padding: 12,
    gap: 4,
  },
  dot: { position: 'absolute', top: 12, end: 12, width: 9, height: 9, borderRadius: 5 },
  roomName: { fontSize: 14, fontWeight: '700', color: c.text, textAlign: 'auto' },
  roomSub: { fontSize: 12, color: c.text2, textAlign: 'auto' },
  sec: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  secTitle: { fontSize: 17, fontWeight: '700', color: c.text, textAlign: 'auto' },
  secAction: { fontSize: 14, fontWeight: '600', color: c.accent },
}));
