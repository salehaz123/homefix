import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Saves uploaded files on the server's disk (folder from UPLOAD_DIR, default ./uploads).
 * Only this file touches the disk, so later we can switch to cloud storage by changing it alone.
 */
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR ?? 'uploads');

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/heic': '.heic',
  'application/pdf': '.pdf',
};

export const ALLOWED_MIME_TYPES = Object.keys(EXTENSIONS);
export const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

/** Stores the file and returns its storage key (a random name, never the user's file name). */
export async function saveFile(data: Buffer, mimeType: string): Promise<string> {
  await mkdir(UPLOAD_DIR, { recursive: true });
  const key = `${randomUUID()}${EXTENSIONS[mimeType] ?? ''}`;
  await writeFile(path.join(UPLOAD_DIR, key), data);
  return key;
}

export function readStoredFile(key: string): Promise<Buffer> {
  return readFile(path.join(UPLOAD_DIR, path.basename(key)));
}

export async function deleteStoredFile(key: string): Promise<void> {
  await rm(path.join(UPLOAD_DIR, path.basename(key)), { force: true });
}
