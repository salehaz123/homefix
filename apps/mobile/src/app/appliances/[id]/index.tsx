import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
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
import { deleteAppliance, getAppliance, type Appliance } from '../../../lib/appliances';
import { toDateInput } from '../../../lib/warranty';
import { CategoryIcon, Icon, type IconName } from '../../../components/Icon';
import { HeaderButton, Skeleton } from '../../../components/ui';
import { isRTL } from '../../../i18n';
import { makeStyles, textDir, useColors } from '../../../theme';
import { useToast } from '../../../components/Toast';
import { useHome } from '../../../components/HomeProvider';

/**
 * One appliance: details, warranty status, documents, edit and delete.
 * This page has its own address (/appliances/<id>), so a QR sticker can open it directly.
 */
export default function AppliancePage() {
  const styles = useStyles();
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const { token } = useAuth();

  const [appliance, setAppliance] = useState<Appliance | null>(null);
  const [error, setError] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const toast = useToast();
  const { canEdit } = useHome();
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
    } catch (err) {
      toast.showError(err);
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
        <View style={styles.gap}>
          <Skeleton width="60%" height={28} />
          <Skeleton height={190} radius={18} />
          <Skeleton height={120} radius={18} />
        </View>
      </Screen>
    );
  }

  const rows: [IconName, string, string | null][] = [
    ['pricetag-outline', t('appliances.fields.brand'), appliance.brand],
    ['barcode-outline', t('appliances.fields.model'), appliance.model],
    ['location-outline', t('appliances.fields.room'), appliance.room],
    ['finger-print-outline', t('appliances.fields.serialNumber'), appliance.serialNumber],
    ['cart-outline', t('appliances.fields.purchaseDate'), toDateInput(appliance.purchaseDate) || null],
    ['shield-checkmark-outline', t('appliances.fields.warrantyUntil'), toDateInput(appliance.warrantyUntil) || null],
  ];
  const dir = textDir(isRTL(i18n.language));

  const editButton = (
    <HeaderButton
      label={t('common.edit')}
      icon="create-outline"
      tone="outline"
      onPress={() => router.push({ pathname: '/appliances/[id]/edit', params: { id } })}
    />
  );

  // A deleted appliance kept for its repair history: show what was, change nothing.
  const archived = Boolean(appliance.archivedAt);
  const readOnly = archived || !canEdit; // viewers only look

  return (
    <Screen>
      <ScreenHeader title={appliance.name} right={readOnly ? undefined : editButton} parent="/appliances" />

      <View style={styles.gap}>
        {archived && (
          <View style={styles.archived}>
            <Icon name="archive-outline" size={20} color={colors.text2} />
            <Text style={[styles.archivedText, dir]}>{t('appliances.archived')}</Text>
          </View>
        )}
        <View style={styles.card}>
          <View style={styles.hero}>
            <View style={styles.bigIcon}>
              <CategoryIcon category={appliance.category} size={36} color={colors.accent} />
            </View>
            <View style={styles.heroText}>
              <Text style={styles.category}>{t(`categories.${appliance.category}`)}</Text>
              <WarrantyBadge warrantyUntil={appliance.warrantyUntil} />
            </View>
          </View>
          {rows
            .filter(([, , value]) => value)
            .map(([icon, label, value]) => (
              <View key={label} style={styles.row}>
                <Icon name={icon} size={17} color={colors.text3} />
                <Text style={styles.rowLabel}>{label}</Text>
                <Text style={[styles.rowValue, dir]}>{value}</Text>
              </View>
            ))}
          {appliance.notes ? <Text style={[styles.notes, dir]}>{appliance.notes}</Text> : null}
        </View>

        {!archived && <WarrantyCheckCard appliance={appliance} />}

        {!archived && <MaintenanceSection appliance={appliance} />}

        <RepairsSection applianceId={id} readOnly={readOnly} />

        {!archived && <TroubleshootSection appliance={appliance} />}

        <DocumentsSection target={{ kind: 'appliances', id }} />

        {!readOnly && (
          <>
            {confirmDelete && <Text style={[styles.deleteNote, dir]}>{t('appliances.deleteKeepsHistory')}</Text>}
            <Pressable style={styles.deleteButton} onPress={remove} disabled={busy} accessibilityRole="button">
              <Icon name="trash-outline" size={18} color={colors.danger} />
              <Text style={styles.deleteText}>{confirmDelete ? t('appliances.confirmDelete') : t('common.delete')}</Text>
            </Pressable>
          </>
        )}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((c) => ({
  error: { color: c.danger, textAlign: 'center', marginTop: 24 },
  archived: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, backgroundColor: c.card2, borderWidth: 1, borderColor: c.line },
  archivedText: { flex: 1, fontSize: 14, color: c.text2, lineHeight: 20 },
  deleteNote: { fontSize: 13, color: c.text2, textAlign: 'center' },
  gap: { gap: 16 },
  card: { backgroundColor: c.card, borderRadius: 18, padding: 18, gap: 4, borderWidth: 1, borderColor: c.line },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 10 },
  bigIcon: { width: 68, height: 68, borderRadius: 20, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  heroText: { flex: 1, gap: 6 },
  category: { fontSize: 17, fontWeight: '800', color: c.text, textAlign: 'auto' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: c.line, paddingVertical: 10 },
  rowLabel: { flex: 1, fontSize: 14, color: c.text2, textAlign: 'auto' },
  rowValue: { fontSize: 14, color: c.text, fontWeight: '600', flexShrink: 1 },
  notes: { fontSize: 14, color: c.textMid, backgroundColor: c.card2, borderRadius: 12, padding: 12, marginTop: 6 },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.dangerLine,
    backgroundColor: c.card,
  },
  deleteText: { color: c.danger, fontSize: 15, fontWeight: '700' },
}));
