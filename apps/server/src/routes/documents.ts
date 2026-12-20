import { Router, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import { z } from 'zod';

import { DocumentType } from '../generated/prisma/enums.js';
import { canEdit, homeIdsOf } from '../lib/homes.js';
import { prisma } from '../lib/prisma.js';
import { ALLOWED_MIME_TYPES, deleteStoredFile, MAX_FILE_SIZE, readStoredFile, saveFile } from '../lib/storage.js';
import { requireAuth } from '../middleware/requireAuth.js';

export const documentsRouter = Router();

// Keep the upload in memory, check size and type, then save it ourselves.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
  defParamCharset: 'utf8', // keeps Hebrew/Arabic file names readable
  fileFilter: (_req, file, cb) =>
    ALLOWED_MIME_TYPES.includes(file.mimetype) ? cb(null, true) : cb(new Error('UNSUPPORTED_FILE_TYPE')),
});

const typeSchema = z.enum(Object.values(DocumentType) as [DocumentType, ...DocumentType[]]).default('OTHER');

const FILE_LINK_MINUTES = 60;

/**
 * Images and PDFs are opened by the browser/phone directly, which can't send our login header.
 * So each file gets a short-lived signed link instead.
 */
function signedFileUrl(documentId: string): string {
  const sig = jwt.sign({ doc: documentId }, process.env.JWT_SECRET as string, {
    expiresIn: `${FILE_LINK_MINUTES}m`,
    audience: 'file',
  });
  return `/api/documents/${documentId}/file?sig=${sig}`;
}

export function toPublic(doc: { id: string; type: string; fileName: string; mimeType: string; size: number; uploadedAt: Date }) {
  const { id, type, fileName, mimeType, size, uploadedAt } = doc;
  return { id, type, fileName, mimeType, size, uploadedAt, fileUrl: signedFileUrl(id) };
}

async function ownAppliance(userId: string, applianceId: string) {
  const homeIds = await homeIdsOf(userId);
  return prisma.appliance.findFirst({ where: { id: applianceId, homeId: { in: homeIds } } });
}

async function ownDocument(userId: string, documentId: string) {
  const homeIds = await homeIdsOf(userId);
  return prisma.document.findFirst({
    where: { id: documentId, appliance: { homeId: { in: homeIds } } },
    include: { appliance: { select: { homeId: true } } },
  });
}

// GET /api/appliances/:id/documents — files of one appliance
documentsRouter.get('/appliances/:id/documents', requireAuth, async (req, res) => {
  const appliance = await ownAppliance(req.userId!, req.params.id as string);
  if (!appliance) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  const docs = await prisma.document.findMany({
    where: { applianceId: appliance.id, repairId: null }, // repair invoices are listed on the repair itself
    orderBy: { uploadedAt: 'desc' },
  });
  res.json({ documents: docs.map(toPublic) });
});

/** Saves an uploaded file as a document of an appliance (and optionally of one of its repairs). */
async function saveUpload(
  req: Request,
  res: Response,
  target: { applianceId: string; repairId?: string },
) {
  if (!req.file) {
    res.status(400).json({ error: 'FILE_REQUIRED' });
    return;
  }
  const type = typeSchema.safeParse(req.body?.type || undefined);
  if (!type.success) {
    res.status(400).json({ error: 'INVALID_INPUT' });
    return;
  }
  const key = await saveFile(req.file.buffer, req.file.mimetype);
  const doc = await prisma.document.create({
    data: {
      type: type.data,
      fileName: req.file.originalname.slice(0, 200),
      url: key,
      mimeType: req.file.mimetype,
      size: req.file.size,
      applianceId: target.applianceId,
      repairId: target.repairId,
    },
  });
  res.status(201).json({ document: toPublic(doc) });
}

// POST /api/appliances/:id/documents — upload a file (form field "file", optional "type")
documentsRouter.post('/appliances/:id/documents', requireAuth, upload.single('file'), async (req, res) => {
  const appliance = await ownAppliance(req.userId!, req.params.id as string);
  if (!appliance) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  if (!(await canEdit(res, req.userId!, appliance.homeId))) return;
  await saveUpload(req, res, { applianceId: appliance.id });
});

async function ownRepair(userId: string, repairId: string) {
  const homeIds = await homeIdsOf(userId);
  return prisma.repair.findFirst({
    where: { id: repairId, appliance: { homeId: { in: homeIds } } },
    include: { appliance: { select: { homeId: true } } },
  });
}

// GET /api/repairs/:id/documents — invoices and photos of one repair
documentsRouter.get('/repairs/:id/documents', requireAuth, async (req, res) => {
  const repair = await ownRepair(req.userId!, req.params.id as string);
  if (!repair) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  const docs = await prisma.document.findMany({ where: { repairId: repair.id }, orderBy: { uploadedAt: 'desc' } });
  res.json({ documents: docs.map(toPublic) });
});

// POST /api/repairs/:id/documents — upload an invoice or photo for a repair
documentsRouter.post('/repairs/:id/documents', requireAuth, upload.single('file'), async (req, res) => {
  const repair = await ownRepair(req.userId!, req.params.id as string);
  if (!repair) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  if (!(await canEdit(res, req.userId!, repair.appliance.homeId))) return;
  await saveUpload(req, res, { applianceId: repair.applianceId, repairId: repair.id });
});

// GET /api/documents/:id/file?sig=... — the file itself (signed link, no login header needed)
documentsRouter.get('/documents/:id/file', async (req, res) => {
  try {
    const payload = jwt.verify(String(req.query.sig ?? ''), process.env.JWT_SECRET as string, { audience: 'file' });
    if (typeof payload !== 'object' || payload.doc !== req.params.id) throw new Error('bad signature');
  } catch {
    res.status(403).json({ error: 'FORBIDDEN' });
    return;
  }
  const doc = await prisma.document.findUnique({ where: { id: req.params.id } });
  if (!doc) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  const data = await readStoredFile(doc.url);
  res.setHeader('Content-Type', doc.mimeType);
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(data);
});

// DELETE /api/documents/:id — remove a file
documentsRouter.delete('/documents/:id', requireAuth, async (req, res) => {
  const doc = await ownDocument(req.userId!, req.params.id as string);
  if (!doc) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  if (doc.appliance && !(await canEdit(res, req.userId!, doc.appliance.homeId))) return;
  await prisma.document.delete({ where: { id: doc.id } });
  await deleteStoredFile(doc.url);
  res.status(204).end();
});
