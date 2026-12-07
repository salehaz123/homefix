import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../../auth/AuthContext';
import DocumentsSection from '../../../components/DocumentsSection';
import MaintenanceSection from '../../../components/MaintenanceSection';
import RepairsSection from '../../../components/RepairsSection';
import TroubleshootSection from '../../../components/TroubleshootSection';
import Screen from '../../../components/Screen';
import ScreenHeader from '../../../components/ScreenHeader';
import WarrantyBadge from '../../../components/WarrantyBadge';
import WarrantyCheckCard from '../../../components/WarrantyCheckCard';
import { CATEGORY_ICONS, deleteAppliance, getAppliance, type Appliance } from '../../../lib/appliances';
import { toDateInput } from '../../../lib/warranty';

/**
 * One appliance: details, warranty status, documents, edit and delete.
 * This page has its own address (/appliances/<id>), so a QR sticker can open it directly.
 */
export default function AppliancePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { token } = useAuth();

  const [appliance, setAppliance] = useState<Appliance | null>(null);
  const [error, setError] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getAppliance(token!, id)
        .then(setAppliance)
        .catch(() => setError(true));
    }, [token, id]),
  );

  async function remove() {
    if (!confirmDelete) {
      setConfirmDelete(true); // first tap asks, second tap deletes
      return;
    }
    setBusy(true);
    try {
      await deleteAppliance(token!, id);
      router.dismissTo('/appliances'); // back to the list that is already open
    } catch {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <Screen>
        <ScreenHeader title={t('nav.appliances')} parent="/appliances" />
        <Text style={styles.error}>{t('appliances.notFound')}</Text>
      </Screen>
    );
  }

  if (!appliance) {
    return (
      <Screen>
        <ActivityIndicator size="large" color="#1E40AF" style={styles.loader} />
      </Screen>
    );
  }

  const rows: [string, string | null][] = [
    [t('appliances.fields.category'), t(`categories.${appliance.category}`)],
    [t('appliances.fields.brand'), appliance.brand],
    [t('appliances.fields.model'), appliance.model],
    [t('appliances.fields.room'), appliance.room],
    [t('appliances.fields.serialNumber'), appliance.serialNumber],
    [t('appliances.fields.purchaseDate'), toDateInput(appliance.purchaseDate) || null],
    [t('appliances.fields.warrantyUntil'), toDateInput(appliance.warrantyUntil) || null],
  ];

  const editButton = (
    <Pressable
      style={styles.editButton}
      onPress={() => router.push({ pathname: '/appliances/[id]/edit', params: { id } })}
      accessibilityRole="button"
    >
      <Text style={styles.editText}>✏️ {t('common.edit')}</Text>
    </Pressable>
  );

  return (
    <Screen>
      <ScreenHeader title={appliance.name} right={editButton} parent="/appliances" />

      <View style={styles.gap}>
        <View style={styles.card}>
          <View style={styles.top}>
            <Text style={styles.bigIcon}>{CATEGORY_ICONS[appliance.category]}</Text>
            <WarrantyBadge warrantyUntil={appliance.warrantyUntil} />
          </View>
          {rows
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <View key={label} style={styles.row}>
                <Text style={styles.rowLabel}>{label}</Text>
                <Text style={styles.rowValue}>{value}</Text>
              </View>
            ))}
          {appliance.notes ? <Text style={styles.notes}>{appliance.notes}</Text> : null}
        </View>

        <WarrantyCheckCard appliance={appliance} />

        <MaintenanceSection appliance={appliance} />

        <RepairsSection applianceId={id} />

        <TroubleshootSection appliance={appliance} />

        <DocumentsSection target={{ kind: 'appliances', id }} />

        <Pressable style={styles.deleteButton} onPress={remove} disabled={busy} accessibilityRole="button">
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
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  bigIcon: { fontSize: 40 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F9', paddingBottom: 8 },
  rowLabel: { fontSize: 14, color: '#64748B' },
  rowValue: { fontSize: 14, color: '#0F172A', fontWeight: '600', flexShrink: 1 },
  notes: { fontSize: 14, color: '#334155', textAlign: 'auto' },
  deleteButton: { paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: '#FCA5A5', alignItems: 'center' },
  deleteText: { color: '#B91C1C', fontSize: 15, fontWeight: '600' },
});
