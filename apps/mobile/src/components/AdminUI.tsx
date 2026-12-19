import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { timeAgo, type DayCount, type LogEntry } from '../lib/admin';
import { isRTL } from '../i18n';
import { makeStyles, textDir, useColors } from '../theme';
import { Icon, type IconName } from './Icon';

// Building blocks of the admin pages.

/** A big number with a label, an icon and an optional small line under it. */
export function KpiCard({
  icon,
  label,
  value,
  sub,
  tone = 'accent',
  onPress,
}: {
  icon: IconName;
  label: string;
  value: string;
  sub?: string;
  tone?: 'accent' | 'ok' | 'warn' | 'danger' | 'violet';
  onPress?: () => void;
}) {
  const styles = useStyles();
  const c = useColors();
  const look = {
    accent: { fg: c.accent, bg: c.accentSoft },
    ok: { fg: c.ok, bg: c.okSoft },
    warn: { fg: c.warn, bg: c.warnSoft },
    danger: { fg: c.danger, bg: c.dangerSoft },
    violet: { fg: c.violet, bg: c.infoSoft },
  }[tone];
  return (
    <Pressable style={({ pressed }) => [styles.kpi, pressed && onPress && styles.pressed]} onPress={onPress} disabled={!onPress}>
      <View style={styles.kpiTop}>
        <Text style={styles.kpiLabel} numberOfLines={2}>
          {label}
        </Text>
        <View style={[styles.kpiIcon, { backgroundColor: look.bg }]}>
          <Icon name={icon} size={17} color={look.fg} />
        </View>
      </View>
      <Text style={styles.kpiValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {sub ? (
        <Text style={styles.kpiSub} numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** Bars for the last 14 days. Tap a bar to see its day and number. */
export function BarChart({ data, color }: { data: DayCount[]; color?: string }) {
  const styles = useStyles();
  const c = useColors();
  const { t } = useTranslation();
  const [picked, setPicked] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((sum, d) => sum + d.count, 0);
  const shown = picked === null ? null : data[picked];
  const fill = color ?? c.primary;

  return (
    <View style={styles.chart}>
      <View style={styles.chartHead}>
        <Text style={styles.chartTotal}>{total}</Text>
        <Text style={styles.chartCaption}>
          {shown ? `${shown.date} · ${shown.count}` : t('admin.last14')}
        </Text>
      </View>
      <View style={styles.bars} accessibilityLabel={`${t('admin.last14')}: ${total}`}>
        {data.map((d, i) => (
          <Pressable
            key={d.date}
            style={styles.barSlot}
            onPress={() => setPicked(picked === i ? null : i)}
            accessibilityLabel={`${d.date}: ${d.count}`}
          >
            <View
              style={[
                styles.bar,
                {
                  height: `${Math.max(4, (d.count / max) * 100)}%`,
                  backgroundColor: d.count ? fill : c.line,
                  opacity: picked === null || picked === i ? 1 : 0.4,
                },
              ]}
            />
          </Pressable>
        ))}
      </View>
      <View style={styles.axis}>
        <Text style={styles.axisText}>{data[0]?.date.slice(5)}</Text>
        <Text style={styles.axisText}>{t('admin.today')}</Text>
      </View>
    </View>
  );
}

/** One horizontal bar: label, number, and how full compared to the biggest. */
export function HBar({ label, value, max, color, icon }: { label: string; value: number; max: number; color: string; icon?: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.hbar}>
      <View style={styles.hbarHead}>
        {icon}
        <Text style={styles.hbarLabel} numberOfLines={1}>
          {label}
        </Text>
        <Text style={styles.hbarValue}>{value}</Text>
      </View>
      <View style={styles.hbarTrack}>
        <View style={[styles.hbarFill, { width: `${max ? (value / max) * 100 : 0}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

/** Round badge with the first letter of a name. */
export function Avatar({ name, size = 44, admin = false }: { name: string; size?: number; admin?: boolean }) {
  const c = useColors();
  const letter = (name.trim()[0] ?? '?').toUpperCase();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: admin ? c.primary : c.accentSoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: admin ? c.onPrimary : c.accent, fontWeight: '800', fontSize: size * 0.42 }}>{letter}</Text>
    </View>
  );
}

const LOG_LOOK: Record<string, { icon: IconName; tone: 'accent' | 'ok' | 'warn' | 'danger' }> = {
  MAKE_ADMIN: { icon: 'shield-checkmark', tone: 'accent' },
  REMOVE_ADMIN: { icon: 'shield-outline', tone: 'warn' },
  DISABLE: { icon: 'ban', tone: 'danger' },
  ENABLE: { icon: 'play-circle', tone: 'ok' },
  DELETE_USER: { icon: 'trash', tone: 'danger' },
  FEEDBACK_STATUS: { icon: 'chatbox-ellipses', tone: 'accent' },
  FEEDBACK_NOTE: { icon: 'create', tone: 'accent' },
  EXPORT_USERS: { icon: 'download', tone: 'accent' },
};

/** One line of the admin log: who did what to whom, and when. */
export function LogRow({ entry, onOpenUser }: { entry: LogEntry; onOpenUser?: (id: string) => void }) {
  const styles = useStyles();
  const c = useColors();
  const { t, i18n } = useTranslation();
  const look = LOG_LOOK[entry.action] ?? { icon: 'ellipse' as IconName, tone: 'accent' as const };
  const color = { accent: c.accent, ok: c.ok, warn: c.warn, danger: c.danger }[look.tone];
  const bg = { accent: c.accentSoft, ok: c.okSoft, warn: c.warnSoft, danger: c.dangerSoft }[look.tone];
  const status = (entry.details as { status?: string } | null)?.status;
  // Names and emails are often in English: keep each one left-to-right inside an Arabic or Hebrew sentence.
  const isolate = (s: string) => `\u2066${s}\u2069`;
  const text = t(`admin.log.${entry.action}`, {
    admin: isolate(entry.admin ?? t('admin.someone')),
    target: isolate(entry.targetEmail ?? t('admin.someone')),
    status: status ? t(`admin.statuses.${status}`) : '',
    defaultValue: entry.action,
  });
  const canOpen = Boolean(onOpenUser && entry.targetUserId && entry.action !== 'DELETE_USER');
  return (
    <Pressable
      style={styles.logRow}
      onPress={() => canOpen && onOpenUser!(entry.targetUserId!)}
      disabled={!canOpen}
      accessibilityRole={canOpen ? 'link' : undefined}
    >
      <View style={[styles.logIcon, { backgroundColor: bg }]}>
        <Icon name={look.icon} size={17} color={color} />
      </View>
      <View style={styles.logText}>
        <Text style={[styles.logMain, textDir(isRTL(i18n.language))]}>{text}</Text>
        <Text style={styles.logWhen}>
          {timeAgo(entry.createdAt, t)} · {entry.createdAt.slice(0, 16).replace('T', ' ')}
        </Text>
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  logRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  logIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  logText: { flex: 1, gap: 2 },
  logMain: { fontSize: 14, color: c.text },
  logWhen: { fontSize: 12, color: c.text2, textAlign: 'auto' },
  pressed: { opacity: 0.8 },
  kpi: { backgroundColor: c.card, borderRadius: 18, borderWidth: 1, borderColor: c.line, padding: 14, gap: 4 },
  kpiTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  kpiLabel: { flex: 1, fontSize: 13, color: c.text2, fontWeight: '600', textAlign: 'auto' },
  kpiIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  kpiValue: { fontSize: 26, fontWeight: '800', color: c.text, textAlign: 'auto' },
  kpiSub: { fontSize: 12, color: c.text2, textAlign: 'auto' },
  chart: { gap: 8 },
  chartHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  chartTotal: { fontSize: 24, fontWeight: '800', color: c.text },
  chartCaption: { fontSize: 13, color: c.text2 },
  bars: { height: 120, flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  barSlot: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 4 },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  axisText: { fontSize: 11, color: c.text3 },
  hbar: { gap: 5 },
  hbarHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hbarLabel: { flex: 1, fontSize: 14, color: c.text, textAlign: 'auto' },
  hbarValue: { fontSize: 14, fontWeight: '700', color: c.text },
  hbarTrack: { height: 8, borderRadius: 4, backgroundColor: c.chip, overflow: 'hidden' },
  hbarFill: { height: 8, borderRadius: 4 },
}));
