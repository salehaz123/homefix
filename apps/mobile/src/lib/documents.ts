import { Platform } from 'react-native';
import type { DocumentPickerAsset } from 'expo-document-picker';

import { api, API_URL } from './api';

export const DOCUMENT_TYPES = ['WARRANTY', 'RECEIPT', 'INVOICE', 'MANUAL', 'PHOTO', 'OTHER'] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_ICONS: Record<DocumentType, string> = {
  WARRANTY: '🛡️',
  RECEIPT: '🧾',
  INVOICE: '📑',
  MANUAL: '📘',
  PHOTO: '📷',
  OTHER: '📄',
};

/** Documents belong to an appliance (warranty, receipt) or to a repair (invoice, photos). */
export type DocumentTarget = { kind: 'appliances' | 'repairs'; id: string };

export type HomeDocument = {
  id: string;
  type: DocumentType;
  fileName: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
  fileUrl: string; // signed link, valid for about an hour
};

export const listDocuments = (token: string, target: DocumentTarget) =>
  api<{ documents: HomeDocument[] }>(`/${target.kind}/${target.id}/documents`, { token }).then((r) => r.documents);

/** Uploads a picked file. The web gives us a real File; phones give a file path (uri). */
export function uploadDocument(token: string, target: DocumentTarget, file: DocumentPickerAsset, type: DocumentType) {
  const form = new FormData();
  form.append('type', type);
  if (Platform.OS === 'web' && file.file) {
    form.append('file', file.file, file.name);
  } else {
    form.append('file', { uri: file.uri, name: file.name, type: file.mimeType ?? 'application/octet-stream' } as never);
  }
  return api<{ document: HomeDocument }>(`/${target.kind}/${target.id}/documents`, {
    method: 'POST',
    body: form,
    token,
  }).then((r) => r.document);
}

export const deleteDocument = (token: string, id: string) => api<void>(`/documents/${id}`, { method: 'DELETE', token });

export const fullFileUrl = (doc: HomeDocument) => `${API_URL}${doc.fileUrl}`;

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
