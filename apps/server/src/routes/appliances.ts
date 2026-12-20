import { Router } from 'express';
import { z } from 'zod';

import { ApplianceCategory } from '../generated/prisma/enums.js';
import { aiEnabled } from '../lib/assistant.js';
import { canEdit, getOrCreateHome, homeIdsOf } from '../lib/homes.js';
import { imageUpload, prepareImage } from '../lib/images.js';
import { readLabel } from '../lib/labelScan.js';
import { prisma } from '../lib/prisma.js';
import { deleteStoredFile } from '../lib/storage.js';
import { optionalDate, optionalText } from '../lib/validation.js';
import { requireAuth } from '../middleware/requireAuth.js';

export const appliancesRouter = Router();
appliancesRouter.use(requireAuth); // every route here needs a logged-in user

const applianceSchema = z
  .object({
    category: z.enum(Object.values(ApplianceCategory) as [ApplianceCategory, ...ApplianceCategory[]]),
    name: z.string().trim().min(1).max(80),
    brand: optionalText(60),
    model: optionalText(60),
    serialNumber: optionalText(80),
    room: optionalText(60),
    purchaseDate: optionalDate,
    warrantyUntil: optionalDate,
    notes: optionalText(1000),
  })
  .refine((a) => !a.purchaseDate || !a.warrantyUntil || a.warrantyUntil >= a.purchaseDate, {
    message: 'Warranty must end after the purchase date',
    path: ['warrantyUntil'],
  });

/** Photos to the AI per user per day (label scans and assistant photos together), so the bill stays small. */
export const PHOTOS_PER_DAY = 40;

/**
 * Finds an appliance only if it belongs to one of the user's homes.
 * Deleted appliances that were kept for their repair history (archived) can still be viewed, not changed.
 */
async function findOwnAppliance(userId: string, id: string, { withArchived = false } = {}) {
  const homeIds = await homeIdsOf(userId);
  return prisma.appliance.findFirst({
    where: { id, homeId: { in: homeIds }, ...(withArchived ? {} : { archivedAt: null }) },
  });
}

// POST /api/appliances/scan-label — photo of the appliance's label → brand, model, serial number, type
appliancesRouter.post('/scan-label', imageUpload.single('image'), async (req, res) => {
  if (!aiEnabled()) {
    res.status(503).json({ error: 'AI_NOT_CONFIGURED' });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: 'INVALID_INPUT' });
    return;
  }
  const userId = req.userId!;
  const photosToday = await prisma.aiUsage.count({
    where: { userId, withImage: true, createdAt: { gte: new Date(Date.now() - 86_400_000) } },
  });
  if (photosToday >= PHOTOS_PER_DAY) {
    res.status(429).json({ error: 'TOO_MANY_PHOTOS' });
    return;
  }

  let image;
  try {
    image = await prepareImage(req.file.buffer);
  } catch {
    res.status(400).json({ error: 'UNSUPPORTED_FILE_TYPE' });
    return;
  }

  const language = z.enum(['en', 'ar', 'he']).catch('en').parse(req.body?.language);
  try {
    const { label, usage } = await readLabel(image, language);
    await prisma.aiUsage.create({ data: { userId, ...usage, withImage: true } });
    res.json({ label });
  } catch (err) {
    console.error('Label scan failed:', err instanceof Error ? err.message : err);
    res.status(502).json({ error: 'AI_ERROR' });
  }
});

// GET /api/appliances — list my appliances
appliancesRouter.get('/', async (req, res) => {
  const home = await getOrCreateHome(req.userId!);
  const appliances = await prisma.appliance.findMany({
    where: { homeId: home.id, archivedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ appliances });
});

// GET /api/appliances/:id — one appliance
appliancesRouter.get('/:id', async (req, res) => {
  const appliance = await findOwnAppliance(req.userId!, req.params.id as string, { withArchived: true });
  if (!appliance) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  res.json({ appliance });
});

// POST /api/appliances — add an appliance
appliancesRouter.post('/', async (req, res) => {
  const parsed = applianceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT', details: parsed.error.issues });
    return;
  }
  const home = await getOrCreateHome(req.userId!);
  if (!(await canEdit(res, req.userId!, home.id))) return;
  const appliance = await prisma.appliance.create({ data: { ...parsed.data, homeId: home.id } });
  res.status(201).json({ appliance });
});

// PUT /api/appliances/:id — update an appliance
appliancesRouter.put('/:id', async (req, res) => {
  const existing = await findOwnAppliance(req.userId!, req.params.id as string);
  if (!existing) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  const parsed = applianceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT', details: parsed.error.issues });
    return;
  }
  if (!(await canEdit(res, req.userId!, existing.homeId))) return;
  const appliance = await prisma.appliance.update({ where: { id: existing.id }, data: parsed.data });
  res.json({ appliance });
});

// DELETE /api/appliances/:id — remove an appliance
appliancesRouter.delete('/:id', async (req, res) => {
  const existing = await findOwnAppliance(req.userId!, req.params.id as string);
  if (!existing) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  if (!(await canEdit(res, req.userId!, existing.homeId))) return;
  // An appliance with repairs is archived, not deleted: it disappears from the lists,
  // but its repairs, their costs and invoices stay in the repair log. Its maintenance stops.
  if ((await prisma.repair.count({ where: { applianceId: existing.id } })) > 0) {
    await prisma.$transaction([
      prisma.appliance.update({ where: { id: existing.id }, data: { archivedAt: new Date() } }),
      prisma.maintenanceTask.updateMany({ where: { applianceId: existing.id }, data: { isActive: false } }),
    ]);
    res.status(204).end();
    return;
  }
  // No history to keep: remove it. The database removes its documents too (cascade); we also remove their files.
  const docs = await prisma.document.findMany({ where: { applianceId: existing.id }, select: { url: true } });
  await prisma.appliance.delete({ where: { id: existing.id } });
  await Promise.all(docs.map((d) => deleteStoredFile(d.url)));
  res.status(204).end();
});
