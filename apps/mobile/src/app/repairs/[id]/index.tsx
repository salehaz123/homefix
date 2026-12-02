import { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../../auth/AuthContext';
import DocumentsSection from '../../../components/DocumentsSection';
import { StatusBadge } from '../../../components/RepairCard';
import Screen from '../../../components/Screen';
import ScreenHeader from '../../../components/ScreenHeader';
import { CATEGORY_ICONS } from '../../../lib/appliances';
import { deleteRepair, formatShekel, getRepair, toInput, updateRepair, type Repair } from '../../../lib/repairs';
import { todayYmd } from '../../../lib/schedule';

const ltr = (s: string) => `⁦${s}⁩`;

/** One repair: details, call the technician, mark fixed, invoices and photos, edit, delete. */
export default function RepairPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { token } = useAuth();

  const [repair, setRepair] = useState<Repair | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getRepair(token!, id)
        .then(setRepair)
        .catch(() => setError(true));
    }, [token, id]),
  );

  async function markFixed() {
    if (!repair) return;
    setBusy(true);
    try {
      const today = todayYmd();
      const fixedAt = today >= repair.reportedAt.slice(0, 10) ? today : repair.reportedAt.slice(0, 10);
      setRepair(await updateRepair(token!, id, { ...toInput(repair), status: 'FIXED', fixedAt }));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirmDelete) {
      setConfirmDelete(true); // first tap asks, second tap deletes
      return;
    }
    await deleteRepair(token!, id);
    if (router.canGoBack()) router.back();
    else router.replace('/repairs');
  }

  if (error) {
    return (
      <Screen>
        <ScreenHeader title={t('repairs.sectionTitle')} parent="/repairs" />
        <Text style={styles.error}>{t('repairs.notFound')}</Text>
      </Screen>
    );
  }
  if (!repair) {
    return (
      <Screen>
        <ActivityIndicator size="large" color="#1E40AF" style={styles.loader} />
      </Screen>
    );
  }

  const editButton = (
    <Pressable
      style={styles.editButton}
      onPress={() => router.push({ pathname: '/repairs/[id]/edit', params: { id } })}
      accessibilityRole="button"
    >
      <Text style={styles.editText}>✏️ {t('common.edit')}</Text>
    </Pressable>
  );

  const rows: [string, string | null][] = [
    [t('repairs.fields.reportedAt'), ltr(repair.reportedAt.slice(0, 10))],
    [t('repairs.fields.fixedAt'), repair.fixedAt ? ltr(repair.fixedAt.slice(0, 10)) : null],
    [t('repairs.fields.cost'), repair.cost !== null ? ltr(formatShekel(Number(repair.cost))) : null],
  ];

  return (
    <Screen>
      <ScreenHeader title={t('repairs.sectionTitle')} right={editButton} parent="/repairs" />

      <View style={styles.gap}>
        <View style={styles.card}>
          <StatusBadge status={repair.status} />
          <Text style={styles.title}>{repair.title}</Text>
          {repair.description ? <Text style={styles.text}>{repair.description}</Text> : null}
          <Pressable
            onPress={() => router.push({ pathname: '/appliances/[id]', params: { id: repair.appliance.id } })}
            accessibilityRole="link"
          >
            <Text style={styles.link}>
              {CATEGORY_ICONS[repair.appliance.category]} {repair.appliance.name}
            </Text>
          </Pressable>
          {rows
            .filter(([, v]) => v)
            .map(([label, value]) => (
              <View key={label} style={styles.row}>
                <Text style={styles.rowLabel}>{label}</Text>
                <Text style={styles.rowValue}>{value}</Text>
              </View>
            ))}

          {repair.status !== 'FIXED' && (
            <Pressable style={[styles.fixedButton, busy && styles.busy]} onPress={markFixed} disabled={busy} accessibilityRole="button">
              {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.fixedText}>✓ {t('repairs.markFixed')}</Text>}
            </Pressable>
          )}
        </View>

        {(repair.technicianName || repair.technicianPhone || repair.company) && (
          <View style={styles.card}>
            <Text style={styles.section}>👷 {t('repairs.technician')}</Text>
            {repair.technicianName ? <Text style={styles.text}>{repair.technicianName}</Text> : null}
            {repair.company ? <Text style={styles.muted}>{repair.company}</Text> : null}
            {repair.technicianPhone ? (
              <Pressable
                style={styles.call}
                onPress={() => Linking.openURL(`tel:${repair.technicianPhone!.replace(/[\s-]/g, '')}`)}
                accessibilityRole="button"
              >
                <Text style={styles.callText}>
                  📞 {t('repairs.call')} {ltr(repair.technicianPhone)}
                </Text>
              </Pressable>
            ) : null}
          </View>
        )}

        <DocumentsSection target={{ kind: 'repairs', id }} types={['INVOICE', 'PHOTO', 'OTHER']} />

        <Pressable style={styles.deleteButton} onPress={remove} accessibilityRole="button">
          <Text style={styles.deleteText}>{confirmDelete ? t('appliances.confirmDelete') : t('common.delete')}</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: 32 },
  error: { color: '#B91C1C', textAlign: 'center', marginTop: 24 },
  gap: { gap: 16 },
  editButton: { borderWidth: 1, borderColor: '#1E40AF', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  editText: { color: '#1E40AF', fontWeight: '600', fontSize: 14 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, gap: 10, borderWidth: 1, borderColor: '#E2E8F0' },
  title: { fontSize: 20, fontWeight: '700', color: '#0F172A', textAlign: 'auto' },
  text: { fontSize: 15, color: '#334155', textAlign: 'auto' },
  muted: { fontSize: 14, color: '#64748B', textAlign: 'auto' },
  link: { fontSize: 15, color: '#1E40AF', fontWeight: '600', textAlign: 'auto' },
  section: { fontSize: 17, fontWeight: '700', color: '#0F172A', textAlign: 'auto' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 8 },
  rowLabel: { fontSize: 14, color: '#64748B' },
  rowValue: { fontSize: 14, color: '#0F172A', fontWeight: '600' },
  fixedButton: { backgroundColor: '#16A34A', borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  busy: { opacity: 0.7 },
  fixedText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  call: { backgroundColor: '#EFF6FF', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  callText: { color: '#1E40AF', fontSize: 15, fontWeight: '600' },
  deleteButton: { paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: '#FCA5A5', alignItems: 'center' },
  deleteText: { color: '#B91C1C', fontSize: 15, fontWeight: '600' },
});
