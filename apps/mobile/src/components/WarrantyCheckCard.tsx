import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import type { Appliance } from '../lib/appliances';
import { getItem, setItem } from '../lib/storage';
import { warrantyChecklist } from '../lib/warrantyCheck';
import { warrantyStatus } from '../lib/warranty';

/**
 * Shown when the warranty ends within 30 days: what to check now, while a repair is still free.
 * Ticks are remembered on this device.
 */
export default function WarrantyCheckCard({ appliance }: { appliance: Appliance }) {
  const { t } = useTranslation();
  const { status, daysLeft } = warrantyStatus(appliance.warrantyUntil);
  const storageKey = `warrantycheck.${appliance.id}.${appliance.warrantyUntil?.slice(0, 10) ?? ''}`;
  const [done, setDone] = useState<string[]>([]);

  useEffect(() => {
    getItem(storageKey)
      .then((saved) => setDone(saved ? (JSON.parse(saved) as string[]) : []))
      .catch(() => setDone([]));
  }, [storageKey]);

  if (status !== 'expiring') return null;

  const items = warrantyChecklist(appliance.category);

  function toggle(key: string) {
    const next = done.includes(key) ? done.filter((k) => k !== key) : [...done, key];
    setDone(next);
    setItem(storageKey, JSON.stringify(next)).catch(() => {});
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>
        🛡️{' '}
        {daysLeft === 0
          ? t('warrantyCheck.titleToday')
          : daysLeft === 1
            ? t('warrantyCheck.titleTomorrow')
            : t('warrantyCheck.title', { days: daysLeft })}
      </Text>
      <Text style={styles.intro}>{t('warrantyCheck.intro')}</Text>

      {items.map((key) => {
        const on = done.includes(key);
        return (
          <Pressable
            key={key}
            onPress={() => toggle(key)}
            style={styles.row}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
          >
            <View style={[styles.box, on && styles.boxOn]}>{on && <Text style={styles.tick}>✓</Text>}</View>
            <Text style={[styles.rowText, on && styles.rowTextOn]}>{t(`warrantyCheck.items.${key}`)}</Text>
          </Pressable>
        );
      })}

      <Text style={styles.count}>{t('warrantyCheck.count', { done: done.filter((k) => items.includes(k)).length, total: items.length })}</Text>

      <Pressable
        style={styles.button}
        onPress={() => router.push({ pathname: '/repairs/new', params: { applianceId: appliance.id } })}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>🛠️ {t('warrantyCheck.report')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFBEB', borderRadius: 16, padding: 16, gap: 10, borderWidth: 1, borderColor: '#FCD34D' },
  title: { fontSize: 16, fontWeight: '700', color: '#92400E', textAlign: 'auto' },
  intro: { fontSize: 14, color: '#78350F', textAlign: 'auto' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2 },
  box: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#D97706',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  boxOn: { backgroundColor: '#D97706' },
  tick: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  rowText: { flex: 1, fontSize: 14, color: '#1F2937', textAlign: 'auto' },
  rowTextOn: { color: '#92400E', textDecorationLine: 'line-through' },
  count: { fontSize: 13, color: '#92400E', textAlign: 'auto' },
  button: { backgroundColor: '#B45309', borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  buttonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
