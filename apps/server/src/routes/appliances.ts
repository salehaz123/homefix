import { Router } from 'express';
import { z } from 'zod';

import { ApplianceCategory } from '../generated/prisma/enums.js';
import { getOrCreateHome, homeIdsOf } from '../lib/homes.js';
import { prisma } from '../lib/prisma.js';
import { deleteStoredFile } from '../lib/storage.js';
import { requireAuth } from '../middleware/requireAuth.js';

export const appliancesRouter = Router();
appliancesRouter.use(requireAuth); // every route here needs a logged-in user

// Dates come from the app as "YYYY-MM-DD" (or empty = no date).
const optionalDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s)) // rejects e.g. Feb 30
  .transform((s) => new Date(`${s}T00:00:00.000Z`))
  .nullable()
  .optional();

// Empty text becomes null, so we don't store "" in the database.
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => (s === '' ? null : s))
    .nullable()
    .optional();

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

/** Finds an appliance only if it belongs to one of the user's homes. */
async function findOwnAppliance(userId: string, id: string) {
  const homeIds = await homeIdsOf(userId);
  return prisma.appliance.findFirst({ where: { id, homeId: { in: homeIds } } });
}

// GET /api/appliances — list my appliances
appliancesRouter.get('/', async (req, res) => {
  const home = await getOrCreateHome(req.userId!);
  const appliances = await prisma.appliance.findMany({
    where: { homeId: home.id },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ appliances });
});

// GET /api/appliances/:id — one appliance
appliancesRouter.get('/:id', async (req, res) => {
  const appliance = await findOwnAppliance(req.userId!, req.params.id as string);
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
  // The database removes the appliance's documents too (cascade); we also remove their files.
  const docs = await prisma.document.findMany({ where: { applianceId: existing.id }, select: { url: true } });
  await prisma.appliance.delete({ where: { id: existing.id } });
  await Promise.all(docs.map((d) => deleteStoredFile(d.url)));
  res.status(204).end();
});
