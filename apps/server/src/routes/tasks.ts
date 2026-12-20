import { Router } from 'express';
import { z } from 'zod';

import { getOrCreateHome, homeIdsOf } from '../lib/homes.js';
import { prisma } from '../lib/prisma.js';
import { addDays, dateString, optionalText, startOfToday } from '../lib/validation.js';
import { requireAuth } from '../middleware/requireAuth.js';

/**
 * Preventive maintenance: recurring tasks ("clean the AC filter every 90 days"),
 * marking them done, and the history of when they were done.
 */
export const tasksRouter = Router();
tasksRouter.use(requireAuth);

const taskSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: optionalText(1000),
  templateKey: z.string().trim().max(50).nullable().optional(),
  applianceId: z.string().nullable().optional(),
  intervalDays: z.number().int().min(1).max(3650), // from every day up to every 10 years
  nextDueAt: dateString, // the next date this task is due
});

const completeSchema = z.object({
  doneOn: dateString.optional(), // the day it was done (the app sends the user's local date)
  notes: optionalText(1000),
});

// What we send back for each task.
const taskInclude = {
  appliance: { select: { id: true, name: true, category: true } },
} as const;

async function ownTask(userId: string, id: string) {
  const homeIds = await homeIdsOf(userId);
  return prisma.maintenanceTask.findFirst({ where: { id, homeId: { in: homeIds } } });
}

/** An appliance id is only accepted if it is in the user's own home. */
async function applianceInHome(homeId: string, applianceId: string | null | undefined) {
  if (!applianceId) return true;
  return Boolean(await prisma.appliance.findFirst({ where: { id: applianceId, homeId, archivedAt: null } }));
}

// GET /api/tasks?applianceId=... — tasks, the soonest due first
tasksRouter.get('/', async (req, res) => {
  const home = await getOrCreateHome(req.userId!);
  const applianceId = typeof req.query.applianceId === 'string' ? req.query.applianceId : undefined;
  const tasks = await prisma.maintenanceTask.findMany({
    where: { homeId: home.id, isActive: true, ...(applianceId ? { applianceId } : {}) },
    include: taskInclude,
    orderBy: { nextDueAt: 'asc' },
  });
  res.json({ tasks });
});

// GET /api/tasks/:id — one task with its history
tasksRouter.get('/:id', async (req, res) => {
  const task = await ownTask(req.userId!, req.params.id as string);
  if (!task) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  const full = await prisma.maintenanceTask.findUnique({
    where: { id: task.id },
    include: {
      ...taskInclude,
      logs: { orderBy: { doneAt: 'desc' }, take: 50, include: { doneBy: { select: { name: true } } } },
    },
  });
  res.json({ task: full });
});

// POST /api/tasks — add a task
tasksRouter.post('/', async (req, res) => {
  const parsed = taskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT', details: parsed.error.issues });
    return;
  }
  const home = await getOrCreateHome(req.userId!);
  if (!(await applianceInHome(home.id, parsed.data.applianceId))) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  const task = await prisma.maintenanceTask.create({
    data: { ...parsed.data, homeId: home.id, triggerType: 'TIME' },
    include: taskInclude,
  });
  res.status(201).json({ task });
});

// PUT /api/tasks/:id — change a task
tasksRouter.put('/:id', async (req, res) => {
  const existing = await ownTask(req.userId!, req.params.id as string);
  if (!existing) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  const parsed = taskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT', details: parsed.error.issues });
    return;
  }
  if (!(await applianceInHome(existing.homeId, parsed.data.applianceId))) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  const task = await prisma.maintenanceTask.update({ where: { id: existing.id }, data: parsed.data, include: taskInclude });
  res.json({ task });
});

// POST /api/tasks/:id/complete — "I did it": save to history and move the next due date
tasksRouter.post('/:id/complete', async (req, res) => {
  const existing = await ownTask(req.userId!, req.params.id as string);
  if (!existing) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  const parsed = completeSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT', details: parsed.error.issues });
    return;
  }
  const doneOn = parsed.data.doneOn ?? startOfToday();
  // A day ahead is allowed for time zones; anything later hasn't happened yet.
  if (doneOn > addDays(startOfToday(), 1)) {
    res.status(400).json({ error: 'DATE_IN_FUTURE' });
    return;
  }
  const task = await completeOnce(existing, doneOn, req.userId!, parsed.data.notes);
  res.json({ task });
});

type TaskRow = NonNullable<Awaited<ReturnType<typeof ownTask>>>;

/**
 * Saves "done" once. If the same request arrives twice (a double tap, or the phone resending it),
 * the second one finds the task already done that day and changes nothing.
 * The next date counts from the latest time it was done: logging an older, forgotten time
 * adds it to the history but doesn't move the schedule back.
 */
export async function completeOnce(existing: TaskRow, doneOn: Date, userId: string, notes?: string | null) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'task:' + existing.id}))`;
    const current = await tx.maintenanceTask.findUniqueOrThrow({ where: { id: existing.id } });
    const sameDay = await tx.maintenanceLog.findFirst({ where: { taskId: current.id, doneAt: doneOn } });
    if (!sameDay) {
      await tx.maintenanceLog.create({ data: { taskId: current.id, doneById: userId, doneAt: doneOn, notes } });
    }
    const latest = current.lastDoneAt && current.lastDoneAt > doneOn ? current.lastDoneAt : doneOn;
    return tx.maintenanceTask.update({
      where: { id: current.id },
      data: { lastDoneAt: latest, nextDueAt: addDays(latest, current.intervalDays ?? 30) },
      include: taskInclude,
    });
  });
}

// DELETE /api/tasks/:id — remove a task (and its history)
tasksRouter.delete('/:id', async (req, res) => {
  const existing = await ownTask(req.userId!, req.params.id as string);
  if (!existing) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  await prisma.maintenanceTask.delete({ where: { id: existing.id } });
  res.status(204).end();
});
