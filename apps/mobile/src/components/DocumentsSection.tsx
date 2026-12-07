import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { ApiError } from '../lib/api';
import {
  deleteDocument,
  DOCUMENT_ICONS,
  formatSize,
  fullFileUrl,
  listDocuments,
  uploadDocument,
  type DocumentTarget,
  type DocumentType,
  type HomeDocument,
} from '../lib/documents';

type Props = {
  target: DocumentTarget;
  /** Which kinds of document can be uploaded here (the first one is chosen by default). */
  types?: DocumentType[];
};

/** Files of an appliance (warranty, receipt) or a repair (invoice, photos): list, open, upload, delete. */
export default function DocumentsSection({ target, types = ['WARRANTY', 'RECEIPT', 'MANUAL', 'PHOTO', 'OTHER'] }: Props) {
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
      <Text style={styles.title}>📎 {t('documents.title')}</Text>

      {loading ? (
        <ActivityIndicator color="#1E40AF" />
      ) : docs.length === 0 ? (
        <Text style={styles.muted}>{t(target.kind === 'repairs' ? 'documents.emptyRepair' : 'documents.empty')}</Text>
      ) : (
        docs.map((doc) => (
          <View key={doc.id} style={styles.docRow}>
            <Pressable style={styles.docInfo} onPress={() => Linking.openURL(fullFileUrl(doc))} accessibilityRole="link">
              <Text style={styles.docIcon}>{DOCUMENT_ICONS[doc.type]}</Text>
              <View style={styles.flex}>
                <Text style={styles.docName} numberOfLines={1}>
                  {doc.fileName}
                </Text>
                <Text style={styles.muted}>
                  {t(`documents.types.${doc.type}`)} · {formatSize(doc.size)}
                </Text>
              </View>
            </Pressable>
            <Pressable onPress={() => remove(doc.id)} accessibilityRole="button">
              <Text style={styles.delete}>{confirmId === doc.id ? t('documents.confirmDelete') : '🗑️'}</Text>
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
            <Text style={[styles.chipText, dt === type && styles.chipTextActive]}>
              {DOCUMENT_ICONS[dt]} {t(`documents.types.${dt}`)}
            </Text>
          </Pressable>
        ))}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable style={styles.upload} onPress={pickAndUpload} disabled={uploading} accessibilityRole="button">
        {uploading ? <ActivityIndicator color="#1E40AF" /> : <Text style={styles.uploadText}>+ {t('documents.upload')}</Text>}
      </Pressable>
      <Text style={styles.hint}>{t('documents.hint')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, gap: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  title: { fontSize: 17, fontWeight: '700', color: '#0F172A', textAlign: 'auto' },
  muted: { fontSize: 13, color: '#64748B', textAlign: 'auto' },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  docInfo: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  docIcon: { fontSize: 22 },
  flex: { flex: 1 },
  docName: { fontSize: 15, color: '#1E40AF', fontWeight: '600', textAlign: 'auto' },
  delete: { fontSize: 13, color: '#B91C1C', fontWeight: '600', padding: 4 },
  label: { fontSize: 13, fontWeight: '600', color: '#334155', textAlign: 'auto' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  chipActive: { backgroundColor: '#1E40AF', borderColor: '#1E40AF' },
  chipText: { fontSize: 13, color: '#334155' },
  chipTextActive: { color: '#FFFFFF', fontWeight: '600' },
  error: { color: '#B91C1C', fontSize: 14, textAlign: 'auto' },
  upload: { borderWidth: 1, borderColor: '#1E40AF', borderStyle: 'dashed', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  uploadText: { color: '#1E40AF', fontWeight: '600', fontSize: 15 },
  hint: { fontSize: 12, color: '#94A3B8', textAlign: 'center' },
});
