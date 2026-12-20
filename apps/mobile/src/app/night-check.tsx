import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import { getNightCheck, progress, saveNightCheck, toggleItem, type NightCheck } from '../lib/nightCheck';
import { type NightItem } from '../lib/notifications';
import { todayYmd } from '../lib/schedule';
import { syncDeviceAlerts } from '../lib/syncDeviceAlerts';
import { makeStyles, useColors } from '../theme';
import { Icon, NIGHT_ICON, ThingIcon } from '../components/Icon';
import { IconButton } from '../components/ui';
import { useToast } from '../components/Toast';

/** The evening safety check, item by item, with the last two weeks. */
export default function NightCheckPage() {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const { token } = useAuth();
  const toast = useToast();
  const [check, setCheck] = useState<NightCheck | null>(null);
  const [error, setError] = useState(false);
  const saveId = useRef(0);

  useFocusEffect(
    useCallback(() => {
      getNightCheck(token!, todayYmd())
        .then(setCheck)
        .catch(() => setError(true));
    }, [token]),
  );

  async function toggle(item: NightItem) {
    if (!check) return;
    const items = toggleItem(check.items, item);
    const { checked, total } = progress(items, check.chosen);
    const before = check;
    setCheck({ ...check, items, done: checked === total }); // show it right away
    const id = ++saveId.current;
    try {
      const saved = await saveNightCheck(token!, check.date, items);
      if (id === saveId.current) setCheck(saved);
      if (saved.done) syncDeviceAlerts(token!, t); // no alert tonight once it is done
    } catch (err) {
      // Not saved: put the tick back as it was, and say so.
      if (id === saveId.current) setCheck(before);
      toast.showError(err);
    }
  }

  const settingsButton = (
    <IconButton icon="settings-outline" label={t('notifications.settings')} onPress={() => router.push('/notifications/settings')} />
  );

  if (!check) {
    return (
      <Screen>
        <ScreenHeader title={t('nightCheck.title')} right={settingsButton} />
        {error ? (
          <Text style={styles.error}>{t('notifications.loadError')}</Text>
        ) : (
          <ActivityIndicator size="large" color={colors.accent} style={styles.loader} />
        )}
      </Screen>
    );
  }

  const { checked, total } = progress(check.items, check.chosen);

  return (
    <Screen>
      <ScreenHeader title={t('nightCheck.title')} right={settingsButton} />
      {error && <Text style={styles.error}>{t('notifications.saveError')}</Text>}

      <View style={styles.gap}>
        <View style={[styles.summary, check.done && styles.summaryDone]}>
          <Icon name={check.done ? 'checkmark-circle' : 'moon'} size={40} color={check.done ? '#86EFAC' : '#C4B5FD'} />
          <Text style={[styles.summaryTitle, check.done && styles.summaryTitleDone]}>
            {check.done ? t('nightCheck.allDone') : t('nightCheck.progress', { checked, total })}
          </Text>
          <Text style={styles.summaryText}>{check.done ? t('nightCheck.allDoneText') : t('nightCheck.intro')}</Text>
          <View style={styles.bar}>
            <View style={[styles.barFill, { width: `${total ? (checked / total) * 100 : 0}%` }]} />
          </View>
        </View>

        <View style={styles.list}>
          {check.chosen.map((item) => {
            const on = check.items.includes(item);
            return (
              <Pressable
                key={item}
                onPress={() => toggle(item)}
                style={[styles.item, on && styles.itemOn]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
              >
                <View style={[styles.itemIcon, on && styles.itemIconOn]}>
                  <ThingIcon name={NIGHT_ICON[item]} size={24} color={on ? colors.okText : colors.accent} />
                </View>
                <View style={styles.itemTexts}>
                  <Text style={[styles.itemName, on && styles.itemNameOn]}>{t(`nightCheck.items.${item}.name`)}</Text>
                  <Text style={styles.itemTip}>{t(`nightCheck.items.${item}.tip`)}</Text>
                </View>
                <View style={[styles.box, on && styles.boxOn]}>{on && <Text style={styles.tick}>✓</Text>}</View>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            {check.streak > 0 ? t('nightCheck.streak', { count: check.streak }) : t('nightCheck.noStreak')}
          </Text>
          <Text style={styles.hint}>{t('nightCheck.lastTwoWeeks')}</Text>
          <View style={styles.days}>
            {[...check.history].reverse().map((day) => (
              <View
                key={day.date}
                style={[styles.day, day.done && styles.dayDone]}
                accessibilityLabel={`${day.date}: ${day.done ? '✓' : '—'}`}
              />
            ))}
          </View>
        </View>
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((c) => ({
  loader: { marginTop: 32 },
  error: { color: c.danger, textAlign: 'center', marginBottom: 8 },
  gap: { gap: 16 },
  summary: {
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: c.scheme === 'dark' ? '#2B3A55' : '#1E293B',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    gap: 6,
  },
  summaryDone: { backgroundColor: '#14532D' },
  summaryTitle: { fontSize: 20, fontWeight: '700', color: '#FFFFFF', textAlign: 'center' },
  summaryTitleDone: { color: '#DCFCE7' },
  summaryText: { fontSize: 14, color: '#CBD5E1', textAlign: 'center' },
  bar: { alignSelf: 'stretch', height: 8, borderRadius: 4, backgroundColor: '#334155', marginTop: 8, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: '#4ADE80' },
  list: { gap: 10 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: c.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.line,
    padding: 14,
  },
  itemOn: { borderColor: c.okLine, backgroundColor: c.okSoft },
  itemIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  itemIconOn: { backgroundColor: c.card },
  itemTexts: { flex: 1, gap: 2 },
  itemName: { fontSize: 16, fontWeight: '600', color: c.text, textAlign: 'auto' },
  itemNameOn: { color: c.okText },
  itemTip: { fontSize: 13, color: c.text2, textAlign: 'auto' },
  box: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: c.line2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: c.okSolid, borderColor: c.okSolid },
  tick: { color: c.onPrimary, fontWeight: '800', fontSize: 16 },
  card: { backgroundColor: c.card, borderRadius: 16, padding: 16, gap: 8, borderWidth: 1, borderColor: c.line },
  cardTitle: { fontSize: 16, fontWeight: '700', color: c.text, textAlign: 'auto' },
  hint: { fontSize: 13, color: c.text2, textAlign: 'auto' },
  days: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  day: { width: 18, height: 18, borderRadius: 5, backgroundColor: c.line },
  dayDone: { backgroundColor: c.okSolid },
}));
