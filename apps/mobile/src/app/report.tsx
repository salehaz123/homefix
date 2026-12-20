import { useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { useHome } from '../components/HomeProvider';
import { Icon, type IconName } from '../components/Icon';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import { useToast } from '../components/Toast';
import { Spinner } from '../components/ui';
import { isRTL } from '../i18n';
import { exportLink, restoreBackup, type ExportKind, type RestoreCounts } from '../lib/home';
import { makeStyles, textDir, useColors } from '../theme';

/**
 * Taking the home's records out: a maintenance history report to print or save as PDF
 * (useful when selling or renting out the home), a CSV for Excel, and a backup file that can be loaded back.
 */
export default function ReportPage() {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const { token } = useAuth();
  const { canEdit } = useHome();
  const toast = useToast();
  const dir = textDir(isRTL(i18n.language));
  const [busy, setBusy] = useState<string | null>(null);
  const [restored, setRestored] = useState<RestoreCounts | null>(null);

  /** Gets a short-lived link and opens it. */
  async function open(kind: ExportKind) {
    setBusy(kind);
    // A browser only lets a page open a new tab straight from a click, so open it now and fill it in a moment.
    const tab = Platform.OS === 'web' && kind === 'report' ? window.open('', '_blank') : null;
    try {
      const url = await exportLink(token!, kind, i18n.language);
      if (Platform.OS !== 'web') await Linking.openURL(url);
      else if (tab) tab.location.href = url;
      else window.location.assign(url); // a file to download: the page stays where it is
    } catch (err) {
      tab?.close();
      toast.showError(err);
    } finally {
      setBusy(null);
    }
  }

  async function restore() {
    const picked = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
    if (picked.canceled || !picked.assets?.[0]) return;
    const asset = picked.assets[0];
    setBusy('restore');
    setRestored(null);
    try {
      const text = asset.file ? await asset.file.text() : await (await fetch(asset.uri)).text();
      let backup: unknown;
      try {
        backup = JSON.parse(text);
      } catch {
        toast.show(t('report.notBackup'));
        return;
      }
      setRestored(await restoreBackup(token!, backup));
    } catch (err) {
      toast.showError(err);
    } finally {
      setBusy(null);
    }
  }

  const action = (key: ExportKind | 'restore', icon: IconName, title: string, text: string, button: string, onPress: () => void, tone: 'primary' | 'outline' = 'outline') => (
    <View style={styles.card} key={key}>
      <View style={styles.cardTop}>
        <View style={styles.iconBox}>
          <Icon name={icon} size={24} color={colors.accent} />
        </View>
        <View style={styles.flex}>
          <Text style={[styles.cardTitle, dir]}>{title}</Text>
          <Text style={[styles.cardText, dir]}>{text}</Text>
        </View>
      </View>
      <Pressable
        style={[tone === 'primary' ? styles.primary : styles.outline, busy === key && styles.busy]}
        onPress={onPress}
        disabled={busy !== null}
        accessibilityRole="button"
      >
        {busy === key ? (
          <Spinner color={tone === 'primary' ? colors.onPrimary : colors.accent} />
        ) : (
          <Text style={tone === 'primary' ? styles.primaryText : styles.outlineText}>{button}</Text>
        )}
      </Pressable>
    </View>
  );

  return (
    <Screen>
      <ScreenHeader title={t('report.title')} root />
      <View style={styles.stack}>
        <Text style={[styles.intro, dir]}>{t('report.intro')}</Text>
        {action('report', 'document-text-outline', t('report.reportTitle'), t('report.reportText'), t('report.reportButton'), () => open('report'), 'primary')}
        {action('csv', 'grid-outline', t('report.csvTitle'), t('report.csvText'), t('report.csvButton'), () => open('csv'))}

        <Text style={[styles.section, dir]}>{t('report.backupSection')}</Text>
        {action('backup', 'cloud-download-outline', t('report.backupTitle'), t('report.backupText'), t('report.backupButton'), () => open('backup'))}
        {canEdit &&
          action('restore', 'cloud-upload-outline', t('report.restoreTitle'), t('report.restoreText'), t('report.restoreButton'), restore)}
        {restored && (
          <View style={styles.success}>
            <Icon name="checkmark-circle" size={20} color={colors.okText} />
            <Text style={[styles.successText, dir]}>{t('report.restored', restored)}</Text>
          </View>
        )}
        <Text style={[styles.note, dir]}>{t('report.linkNote')}</Text>
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((c) => ({
  flex: { flex: 1 },
  stack: { gap: 12 },
  intro: { fontSize: 14.5, color: c.textMid, lineHeight: 21 },
  section: { fontSize: 15, fontWeight: '800', color: c.text, marginTop: 8 },
  card: { backgroundColor: c.card, borderRadius: 18, padding: 16, gap: 12, borderWidth: 1, borderColor: c.line },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: { width: 48, height: 48, borderRadius: 14, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '800', color: c.text },
  cardText: { fontSize: 13.5, color: c.text2, lineHeight: 19, marginTop: 2 },
  primary: { backgroundColor: c.primary, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  primaryText: { color: c.onPrimary, fontSize: 15, fontWeight: '700' },
  outline: { borderRadius: 12, paddingVertical: 11, alignItems: 'center', borderWidth: 1, borderColor: c.accentLine, backgroundColor: c.card },
  outlineText: { color: c.accent, fontSize: 15, fontWeight: '700' },
  busy: { opacity: 0.7 },
  success: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, backgroundColor: c.okSoft },
  successText: { flex: 1, color: c.okText, fontWeight: '700', fontSize: 14 },
  note: { fontSize: 12.5, color: c.text3, textAlign: 'center', marginTop: 4 },
}));
