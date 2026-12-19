import multer from 'multer';
import sharp from 'sharp';

import { MAX_FILE_SIZE } from './storage.js';

/** Photos are made smaller before they go to the AI (faster, cheaper, same answer). */
export const IMAGE_MAX_SIDE = 1568;

/** Accepts one photo (JPEG, PNG or WebP) in the "image" field, kept in memory. */
export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
  fileFilter: (_req, file, cb) =>
    ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype) ? cb(null, true) : cb(new Error('UNSUPPORTED_FILE_TYPE')),
});

/** Turns a photo the right way up and makes it smaller. Throws if it isn't a real picture. */
export async function prepareImage(buffer: Buffer) {
  const data = await sharp(buffer)
    .rotate()
    .resize(IMAGE_MAX_SIDE, IMAGE_MAX_SIDE, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toBuffer();
  return { data, mediaType: 'image/jpeg' as const };
}
