import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { ApiError } from '../lib/api';
import {
  deleteDocument,
  formatSize,
  fullFileUrl,
  listDocuments,
  uploadDocument,
  type DocumentTarget,
  type DocumentType,
  type HomeDocument,
} from '../lib/documents';
import { makeStyles, useColors } from '../theme';
import { IconLabel } from './ui';
import { DOCUMENT_ICON, Icon } from './Icon';

type Props = {
  target: DocumentTarget;
  /** Which kinds of document can be uploaded here (the first one is chosen by default). */
  types?: DocumentType[];
};

/** Files of an appliance (warranty, receipt) or a repair (invoice, photos): list, open, upload, delete. */
export default function DocumentsSection({ target, types = ['WARRANTY', 'RECEIPT', 'MANUAL', 'PHOTO', 'OTHER'] }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const { token } = useAuth();

  const [docs, setDocs] = useState<HomeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [type, setType] = useState<DocumentType>(types[0]);
  const [error, setError] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setDocs(await listDocuments(token!, target));
    } catch {
      setError(t('appliances.loadError'));
    } finally {
      setLoading(false);
    }
  }, [token, target.kind, target.id, t]); // reload only when the target really changes

  useEffect(() => {
    load();
  }, [load]);

  async function pickAndUpload() {
    setError('');
    const result = await DocumentPicker.getDocumentAsync({
      type: ['image/*', 'application/pdf'],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets[0]) return;

    setUploading(true);
    try {
      const doc = await uploadDocument(token!, target, result.assets[0], type);
      setDocs((d) => [doc, ...d]);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'SERVER_ERROR';
      setError(t(`documents.errors.${code}`, { defaultValue: t('auth.errors.SERVER_ERROR') }));
    } finally {
      setUploading(false);
    }
  }

  async function remove(id: string) {
    // First tap asks, second tap deletes.
    if (confirmId !== id) {
      setConfirmId(id);
      return;
    }
    try {
      await deleteDocument(token!, id);
      setDocs((d) => d.filter((x) => x.id !== id));
    } catch {
      setError(t('auth.errors.SERVER_ERROR'));
    }
    setConfirmId(null);
  }

  return (
    <View style={styles.card}>
      <IconLabel icon="attach-outline" style={styles.title} text={t('documents.title')} />

      {loading ? (
        <ActivityIndicator color={colors.accent} />
      ) : docs.length === 0 ? (
        <Text style={styles.muted}>{t(target.kind === 'repairs' ? 'documents.emptyRepair' : 'documents.empty')}</Text>
      ) : (
        docs.map((doc) => (
          <View key={doc.id} style={styles.docRow}>
            <Pressable style={styles.docInfo} onPress={() => Linking.openURL(fullFileUrl(doc))} accessibilityRole="link">
              <View style={styles.docIcon}>
                <Icon name={DOCUMENT_ICON[doc.type]} size={20} color={colors.accent} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.docName} numberOfLines={1}>
                  {doc.fileName}
                </Text>
                <Text style={styles.muted}>
                  {t(`documents.types.${doc.type}`)} · {formatSize(doc.size)}
                </Text>
              </View>
            </Pressable>
            <Pressable onPress={() => remove(doc.id)} accessibilityRole="button" accessibilityLabel={t('common.delete')} hitSlop={6}>
              {confirmId === doc.id ? (
                <Text style={styles.delete}>{t('documents.confirmDelete')}</Text>
              ) : (
                <Icon name="trash-outline" size={19} color={colors.text3} />
              )}
            </Pressable>
          </View>
        ))
      )}

      <Text style={styles.label}>{t('documents.typeLabel')}</Text>
      <View style={styles.chips}>
        {types.map((dt) => (
          <Pressable
            key={dt}
            onPress={() => setType(dt)}
            style={[styles.chip, dt === type && styles.chipActive]}
            accessibilityRole="radio"
            accessibilityState={{ selected: dt === type }}
          >
            <IconLabel
              icon={DOCUMENT_ICON[dt]}
              style={[styles.chipText, dt === type && styles.chipTextActive]}
              text={t(`documents.types.${dt}`)}
            />
          </Pressable>
        ))}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable style={styles.upload} onPress={pickAndUpload} disabled={uploading} accessibilityRole="button">
        {uploading ? <ActivityIndicator color={colors.accent} /> : <IconLabel icon="cloud-upload-outline" style={styles.uploadText} text={t('documents.upload')} />}
      </Pressable>
      <Text style={styles.hint}>{t('documents.hint')}</Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  card: { backgroundColor: c.card, borderRadius: 16, padding: 20, gap: 12, borderWidth: 1, borderColor: c.line },
  title: { fontSize: 17, fontWeight: '700', color: c.text, textAlign: 'auto' },
  muted: { fontSize: 13, color: c.text2, textAlign: 'auto' },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  docInfo: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  docIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  docName: { fontSize: 15, color: c.accent, fontWeight: '600', textAlign: 'auto' },
  delete: { fontSize: 13, color: c.danger, fontWeight: '600', padding: 4 },
  label: { fontSize: 13, fontWeight: '600', color: c.textMid, textAlign: 'auto' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: c.line2, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  chipActive: { backgroundColor: c.primary, borderColor: c.primary },
  chipText: { fontSize: 13, color: c.textMid },
  chipTextActive: { color: c.onPrimary, fontWeight: '600' },
  error: { color: c.danger, fontSize: 14, textAlign: 'auto' },
  upload: { borderWidth: 1, borderColor: c.primary, borderStyle: 'dashed', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  uploadText: { color: c.accent, fontWeight: '600', fontSize: 15 },
  hint: { fontSize: 12, color: c.text3, textAlign: 'center' },
}));
