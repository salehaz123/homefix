import { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../../auth/AuthContext';
import DocumentsSection from '../../../components/DocumentsSection';
import { StatusBadge } from '../../../components/RepairCard';
import Screen from '../../../components/Screen';
import ScreenHeader from '../../../components/ScreenHeader';
import { deleteRepair, formatShekel, getRepair, toInput, updateRepair, type Repair } from '../../../lib/repairs';
import { todayYmd } from '../../../lib/schedule';
import { makeStyles, useColors } from '../../../theme';
import { HeaderButton, IconLabel, SkeletonList } from '../../../components/ui';
import { CATEGORY_ICON } from '../../../components/Icon';
import { useToast } from '../../../components/Toast';

const ltr = (s: string) => `⁦${s}⁩`;

/** One repair: details, call the technician, mark fixed, invoices and photos, edit, delete. */
export default function RepairPage() {
  const styles = useStyles();
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { token } = useAuth();
  const toast = useToast();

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
    } catch (err) {
      toast.showError(err);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirmDelete) {
      setConfirmDelete(true); // first tap asks, second tap deletes
      return;
    }
    try {
      await deleteRepair(token!, id);
    } catch (err) {
      toast.showError(err);
      return;
    }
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
        <SkeletonList count={2} />
      </Screen>
    );
  }

  const editButton = (
    <HeaderButton
      label={t('common.edit')}
      icon="create-outline"
      tone="outline"
      onPress={() => router.push({ pathname: '/repairs/[id]/edit', params: { id } })}
    />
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
            <IconLabel thing icon={CATEGORY_ICON[repair.appliance.category]} style={styles.link} text={repair.appliance.name} />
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
              {busy ? <ActivityIndicator color={colors.onPrimary} /> : <IconLabel icon="checkmark-circle" style={styles.fixedText} text={t('repairs.markFixed')} />}
            </Pressable>
          )}
        </View>

        {(repair.technicianName || repair.technicianPhone || repair.company) && (
          <View style={styles.card}>
            <IconLabel icon="person-outline" style={styles.section} text={t('repairs.technician')} />
            {repair.technicianName ? <Text style={styles.text}>{repair.technicianName}</Text> : null}
            {repair.company ? <Text style={styles.muted}>{repair.company}</Text> : null}
            {repair.technicianPhone ? (
              <Pressable
                style={styles.call}
                onPress={() => Linking.openURL(`tel:${repair.technicianPhone!.replace(/[\s-]/g, '')}`)}
                accessibilityRole="button"
              >
                <IconLabel icon="call-outline" style={styles.callText} text={`${t('repairs.call')} ${ltr(repair.technicianPhone)}`} />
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

const useStyles = makeStyles((c) => ({
  loader: { marginTop: 32 },
  error: { color: c.danger, textAlign: 'center', marginTop: 24 },
  gap: { gap: 16 },
  editButton: { borderWidth: 1, borderColor: c.primary, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  editText: { color: c.accent, fontWeight: '600', fontSize: 14 },
  card: { backgroundColor: c.card, borderRadius: 16, padding: 20, gap: 10, borderWidth: 1, borderColor: c.line },
  title: { fontSize: 20, fontWeight: '700', color: c.text, textAlign: 'auto' },
  text: { fontSize: 15, color: c.textMid, textAlign: 'auto' },
  muted: { fontSize: 14, color: c.text2, textAlign: 'auto' },
  link: { fontSize: 15, color: c.accent, fontWeight: '600', textAlign: 'auto' },
  section: { fontSize: 17, fontWeight: '700', color: c.text, textAlign: 'auto' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 8 },
  rowLabel: { fontSize: 14, color: c.text2 },
  rowValue: { fontSize: 14, color: c.text, fontWeight: '600' },
  fixedButton: { backgroundColor: c.okSolid, borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  busy: { opacity: 0.7 },
  fixedText: { color: c.onPrimary, fontSize: 15, fontWeight: '600' },
  call: { backgroundColor: c.accentSoft, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  callText: { color: c.accent, fontSize: 15, fontWeight: '600' },
  deleteButton: { paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: c.dangerLine, alignItems: 'center' },
  deleteText: { color: c.danger, fontSize: 15, fontWeight: '600' },
}));
