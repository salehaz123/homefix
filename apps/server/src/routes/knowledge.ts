import { Router } from 'express';

import { homeIdsOf } from '../lib/homes.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { toPublic } from './documents.js';

/**
 * Troubleshooting & manuals: the home's PDF manuals in one place,
 * and what fixed the same kind of appliance before (same brand and model).
 */
export const knowledgeRouter = Router();
knowledgeRouter.use(requireAuth);

const applianceSelect = { id: true, name: true, brand: true, model: true, category: true } as const;

// GET /api/knowledge/manuals?q=...&applianceId=... — manuals of all appliances in the home
knowledgeRouter.get('/manuals', async (req, res) => {
  const homeIds = await homeIdsOf(req.userId!);
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  const applianceId = typeof req.query.applianceId === 'string' ? req.query.applianceId : undefined;
  const contains = { contains: q, mode: 'insensitive' as const };

  const docs = await prisma.document.findMany({
    where: {
      type: 'MANUAL',
      appliance: { homeId: { in: homeIds } },
      ...(applianceId ? { applianceId } : {}),
      ...(q
        ? {
            OR: [
              { fileName: contains },
              { appliance: { name: contains } },
              { appliance: { brand: contains } },
              { appliance: { model: contains } },
            ],
          }
        : {}),
    },
    include: { appliance: { select: applianceSelect } },
    orderBy: { uploadedAt: 'desc' },
  });
  res.json({ manuals: docs.map((d) => ({ ...toPublic(d), appliance: d.appliance })) });
});

// GET /api/knowledge/fixes?applianceId=... — fixed repairs of this appliance and of others with the same brand and model
knowledgeRouter.get('/fixes', async (req, res) => {
  const homeIds = await homeIdsOf(req.userId!);
  const applianceId = typeof req.query.applianceId === 'string' ? req.query.applianceId : '';
  const appliance = await prisma.appliance.findFirst({ where: { id: applianceId, homeId: { in: homeIds } } });
  if (!appliance) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }

  const sameModel =
    appliance.brand && appliance.model
      ? [
          {
            category: appliance.category,
            brand: { equals: appliance.brand, mode: 'insensitive' as const },
            model: { equals: appliance.model, mode: 'insensitive' as const },
          },
        ]
      : [];

  const fixes = await prisma.repair.findMany({
    where: {
      status: 'FIXED',
      appliance: { homeId: { in: homeIds }, OR: [{ id: appliance.id }, ...sameModel] },
    },
    select: {
      id: true,
      title: true,
      description: true,
      fixedAt: true,
      reportedAt: true,
      cost: true,
      technicianName: true,
      company: true,
      appliance: { select: { id: true, name: true } },
    },
    orderBy: [{ fixedAt: 'desc' }, { reportedAt: 'desc' }],
    take: 20,
  });
  res.json({ fixes });
});
