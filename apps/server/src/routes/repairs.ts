import { Router } from 'express';
import { z } from 'zod';

import { RepairStatus } from '../generated/prisma/enums.js';
import { canEdit, getOrCreateHome, homeIdsOf } from '../lib/homes.js';
import { prisma } from '../lib/prisma.js';
import { deleteStoredFile } from '../lib/storage.js';
import { dateString, optionalDate, optionalText } from '../lib/validation.js';
import { requireAuth } from '../middleware/requireAuth.js';

/**
 * Fault & repair log: what broke, when, how much the repair cost,
 * and who fixed it (technician name, phone, company).
 */
export const repairsRouter = Router();
repairsRouter.use(requireAuth);

const repairSchema = z
  .object({
    applianceId: z.string().min(1),
    title: z.string().trim().min(1).max(120),
    description: optionalText(2000),
    status: z.enum(Object.values(RepairStatus) as [RepairStatus, ...RepairStatus[]]).default('OPEN'),
    reportedAt: dateString,
    fixedAt: optionalDate,
    // Shekels with up to 2 decimals, e.g. 350 or 349.90
    cost: z.number().min(0).max(1_000_000).multipleOf(0.01).nullable().optional(),
    technicianName: optionalText(80),
    technicianPhone: optionalText(20).refine((p) => !p || /^[+\d][\d\s-]{5,19}$/.test(p), 'Invalid phone'),
    company: optionalText(80),
  })
  .refine((r) => !r.fixedAt || r.fixedAt >= r.reportedAt, {
    message: 'Fixed date must be on or after the reported date',
    path: ['fixedAt'],
  })
  .refine((r) => !r.fixedAt || r.status === 'FIXED', {
    message: 'Only a fixed repair can have a fixed date',
    path: ['fixedAt'],
  });

const repairInclude = {
  appliance: { select: { id: true, name: true, category: true, homeId: true } },
  reportedBy: { select: { id: true, name: true } },
} as const;

async function ownRepair(userId: string, id: string) {
  const homeIds = await homeIdsOf(userId);
  return prisma.repair.findFirst({ where: { id, appliance: { homeId: { in: homeIds } } }, include: { appliance: { select: { homeId: true } } } });
}

/**
 * The appliance must be in the user's own home, and not deleted —
 * except that a repair already linked to a deleted appliance can still be edited (`keep`).
 */
async function ownApplianceId(userId: string, applianceId: string, keep?: string) {
  const homeIds = await homeIdsOf(userId);
  return prisma.appliance.findFirst({
    where: { id: applianceId, homeId: { in: homeIds }, ...(applianceId === keep ? {} : { archivedAt: null }) },
    select: { id: true, homeId: true },
  });
}

// GET /api/repairs?applianceId=... — newest first
repairsRouter.get('/', async (req, res) => {
  const home = await getOrCreateHome(req.userId!);
  const applianceId = typeof req.query.applianceId === 'string' ? req.query.applianceId : undefined;
  const repairs = await prisma.repair.findMany({
    where: { appliance: { homeId: home.id }, ...(applianceId ? { applianceId } : {}) },
    include: repairInclude,
    orderBy: { reportedAt: 'desc' },
  });
  res.json({ repairs });
});

// GET /api/repairs/:id
repairsRouter.get('/:id', async (req, res) => {
  const repair = await ownRepair(req.userId!, req.params.id as string);
  if (!repair) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  res.json({ repair: await prisma.repair.findUnique({ where: { id: repair.id }, include: repairInclude }) });
});

// POST /api/repairs — report a fault / log a repair
repairsRouter.post('/', async (req, res) => {
  const parsed = repairSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT', details: parsed.error.issues });
    return;
  }
  const appliance = await ownApplianceId(req.userId!, parsed.data.applianceId);
  if (!appliance) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  if (!(await canEdit(res, req.userId!, appliance.homeId))) return;
  const repair = await prisma.repair.create({ data: { ...parsed.data, reportedById: req.userId! }, include: repairInclude });
  res.status(201).json({ repair });
});

// PUT /api/repairs/:id
repairsRouter.put('/:id', async (req, res) => {
  const existing = await ownRepair(req.userId!, req.params.id as string);
  if (!existing) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  const parsed = repairSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT', details: parsed.error.issues });
    return;
  }
  if (!(await ownApplianceId(req.userId!, parsed.data.applianceId, existing.applianceId))) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  if (!(await canEdit(res, req.userId!, existing.appliance.homeId))) return;
  const repair = await prisma.repair.update({ where: { id: existing.id }, data: parsed.data, include: repairInclude });
  res.json({ repair });
});

// DELETE /api/repairs/:id — also removes its invoices/photos
repairsRouter.delete('/:id', async (req, res) => {
  const existing = await ownRepair(req.userId!, req.params.id as string);
  if (!existing) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  if (!(await canEdit(res, req.userId!, existing.appliance.homeId))) return;
  const docs = await prisma.document.findMany({ where: { repairId: existing.id }, select: { url: true } });
  await prisma.repair.delete({ where: { id: existing.id } });
  await Promise.all(docs.map((d) => deleteStoredFile(d.url)));
  res.status(204).end();
});
