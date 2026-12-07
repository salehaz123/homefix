import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import { getNightCheck, progress, saveNightCheck, toggleItem, type NightCheck } from '../lib/nightCheck';
import { NIGHT_ICONS, type NightItem } from '../lib/notifications';
import { todayYmd } from '../lib/schedule';
import { syncDeviceAlerts } from '../lib/syncDeviceAlerts';

/** The evening safety check, item by item, with the last two weeks. */
export default function NightCheckPage() {
  const { t } = useTranslation();
  const { token } = useAuth();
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
    setCheck({ ...check, items, done: checked === total }); // show it right away
    const id = ++saveId.current;
    try {
      const saved = await saveNightCheck(token!, check.date, items);
      if (id === saveId.current) setCheck(saved);
      if (saved.done) syncDeviceAlerts(token!, t); // no alert tonight once it is done
    } catch {
      if (id === saveId.current) setError(true);
    }
  }

  const settingsButton = (
    <Pressable
      onPress={() => router.push('/notifications/settings')}
      style={styles.iconButton}
      accessibilityRole="button"
      accessibilityLabel={t('notifications.settings')}
    >
      <Text style={styles.iconButtonText}>⚙️</Text>
    </Pressable>
  );

  if (!check) {
    return (
      <Screen>
        <ScreenHeader title={t('nightCheck.title')} right={settingsButton} />
        {error ? (
          <Text style={styles.error}>{t('notifications.loadError')}</Text>
        ) : (
          <ActivityIndicator size="large" color="#1E40AF" style={styles.loader} />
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
          <Text style={styles.summaryIcon}>{check.done ? '😴' : '🌙'}</Text>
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
                <Text style={styles.itemIcon}>{NIGHT_ICONS[item]}</Text>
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

const styles = StyleSheet.create({
  loader: { marginTop: 32 },
  error: { color: '#B91C1C', textAlign: 'center', marginBottom: 8 },
  iconButton: { padding: 6 },
  iconButtonText: { fontSize: 20 },
  gap: { gap: 16 },
  summary: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    gap: 6,
  },
  summaryDone: { backgroundColor: '#14532D' },
  summaryIcon: { fontSize: 40 },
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
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  itemOn: { borderColor: '#86EFAC', backgroundColor: '#F0FDF4' },
  itemIcon: { fontSize: 26 },
  itemTexts: { flex: 1, gap: 2 },
  itemName: { fontSize: 16, fontWeight: '600', color: '#0F172A', textAlign: 'auto' },
  itemNameOn: { color: '#166534' },
  itemTip: { fontSize: 13, color: '#64748B', textAlign: 'auto' },
  box: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: '#16A34A', borderColor: '#16A34A' },
  tick: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, gap: 8, borderWidth: 1, borderColor: '#E2E8F0' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A', textAlign: 'auto' },
  hint: { fontSize: 13, color: '#64748B', textAlign: 'auto' },
  days: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  day: { width: 18, height: 18, borderRadius: 5, backgroundColor: '#E2E8F0' },
  dayDone: { backgroundColor: '#22C55E' },
});
