import { Router } from 'express';
import { z } from 'zod';

import { canEdit, getOrCreateHome, homeIdsOf } from '../lib/homes.js';
import { prisma } from '../lib/prisma.js';
import { addDays, dateString, optionalText, startOfToday } from '../lib/validation.js';
import { requireAuth } from '../middleware/requireAuth.js';

/**
 * Preventive maintenance: recurring tasks, marking them done, and the history of when they were done.
 * A task repeats by time ("clean the AC filter every 90 days") or by use
 * ("clean the washing machine every 30 washes": the user counts each use, and it is due when the count is reached).
 */
export const tasksRouter = Router();
tasksRouter.use(requireAuth);

export const USAGE_UNITS = ['CYCLES', 'HOURS', 'USES'] as const; // washes/runs, hours of use, times used

const taskSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    description: optionalText(1000),
    templateKey: z.string().trim().max(50).nullable().optional(),
    applianceId: z.string().nullable().optional(),
    assigneeId: z.string().nullable().optional(), // who in the home usually does it
    triggerType: z.enum(['TIME', 'USAGE']).default('TIME'),
    // By time:
    intervalDays: z.number().int().min(1).max(3650).nullable().optional(), // from every day up to every 10 years
    nextDueAt: dateString.nullable().optional(), // the next date this task is due
    // By use:
    usageUnit: z.enum(USAGE_UNITS).nullable().optional(),
    usageInterval: z.number().int().min(1).max(100_000).nullable().optional(),
    currentUsage: z.number().int().min(0).max(1_000_000).optional(),
    today: dateString.optional(), // the user's own date, to mark a by-use task due today
  })
  .superRefine((task, ctx) => {
    if (task.triggerType === 'TIME') {
      if (!task.intervalDays) ctx.addIssue({ code: 'custom', path: ['intervalDays'], message: 'Required' });
      if (!task.nextDueAt) ctx.addIssue({ code: 'custom', path: ['nextDueAt'], message: 'Required' });
    } else {
      if (!task.usageUnit) ctx.addIssue({ code: 'custom', path: ['usageUnit'], message: 'Required' });
      if (!task.usageInterval) ctx.addIssue({ code: 'custom', path: ['usageInterval'], message: 'Required' });
    }
  });

type TaskBody = z.infer<typeof taskSchema>;

/** What is saved: only the fields of the task's kind. A by-use task is due (today) once its count is reached. */
function taskData(body: TaskBody, currentUsage: number) {
  const { today, triggerType, ...rest } = body;
  if (triggerType === 'TIME') {
    return { ...rest, triggerType, usageUnit: null, usageInterval: null, currentUsage: 0 };
  }
  const count = body.currentUsage ?? currentUsage;
  const reached = count >= (body.usageInterval ?? Infinity);
  return {
    ...rest,
    triggerType,
    intervalDays: null,
    currentUsage: count,
    nextDueAt: reached ? (today ?? startOfToday()) : null,
  };
}

const usageSchema = z
  .object({
    add: z.number().int().min(1).max(1000).optional(), // "+1 wash"
    set: z.number().int().min(0).max(1_000_000).optional(), // "the counter shows 27"
    today: dateString.optional(),
  })
  .refine((u) => (u.add === undefined) !== (u.set === undefined), 'Send add or set');

const completeSchema = z.object({
  doneOn: dateString.optional(), // the day it was done (the app sends the user's local date)
  notes: optionalText(1000),
});

// What we send back for each task.
const taskInclude = {
  appliance: { select: { id: true, name: true, category: true } },
  assignee: { select: { id: true, name: true } },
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

/** A task can only be given to someone who lives in the home. */
async function assigneeInHome(homeId: string, assigneeId: string | null | undefined) {
  if (!assigneeId) return true;
  return Boolean(await prisma.homeMember.findUnique({ where: { homeId_userId: { homeId, userId: assigneeId } } }));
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
  if (!(await canEdit(res, req.userId!, home.id))) return;
  if (!(await applianceInHome(home.id, parsed.data.applianceId)) || !(await assigneeInHome(home.id, parsed.data.assigneeId))) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  const task = await prisma.maintenanceTask.create({
    data: { ...taskData(parsed.data, 0), homeId: home.id },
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
  if (!(await canEdit(res, req.userId!, existing.homeId))) return;
  if (
    !(await applianceInHome(existing.homeId, parsed.data.applianceId)) ||
    !(await assigneeInHome(existing.homeId, parsed.data.assigneeId))
  ) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  const task = await prisma.maintenanceTask.update({
    where: { id: existing.id },
    data: taskData(parsed.data, existing.currentUsage),
    include: taskInclude,
  });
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
  if (!(await canEdit(res, req.userId!, existing.homeId))) return;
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
      await tx.maintenanceLog.create({ data: { taskId: current.id, doneById: userId, doneAt: doneOn, loggedAt: new Date(), notes } });
    }
    const latest = current.lastDoneAt && current.lastDoneAt > doneOn ? current.lastDoneAt : doneOn;
    if (current.triggerType === 'USAGE') {
      // By use: start counting again from zero (a repeated "done" the same day changes nothing more).
      return tx.maintenanceTask.update({
        where: { id: current.id },
        data: { lastDoneAt: latest, ...(sameDay ? {} : { currentUsage: 0, nextDueAt: null }) },
        include: taskInclude,
      });
    }
    return tx.maintenanceTask.update({
      where: { id: current.id },
      data: { lastDoneAt: latest, nextDueAt: addDays(latest, current.intervalDays ?? 30) },
      include: taskInclude,
    });
  });
}

// POST /api/tasks/:id/usage — count use of a by-use task: { add: 1 } or { set: 27 }
tasksRouter.post('/:id/usage', async (req, res) => {
  const existing = await ownTask(req.userId!, req.params.id as string);
  if (!existing || existing.triggerType !== 'USAGE') {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  const parsed = usageSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT', details: parsed.error.issues });
    return;
  }
  if (!(await canEdit(res, req.userId!, existing.homeId))) return;
  const { add, set, today } = parsed.data;
  const task = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'task:' + existing.id}))`;
    const current = await tx.maintenanceTask.findUniqueOrThrow({ where: { id: existing.id } });
    const count = set ?? current.currentUsage + (add ?? 0);
    const reached = count >= (current.usageInterval ?? Infinity);
    return tx.maintenanceTask.update({
      where: { id: current.id },
      data: {
        currentUsage: count,
        // Due from the day the count was reached; back to "not yet" if it was set lower.
        nextDueAt: reached ? (current.nextDueAt ?? today ?? startOfToday()) : null,
      },
      include: taskInclude,
    });
  });
  res.json({ task });
});

// DELETE /api/tasks/:id — remove a task (and its history)
tasksRouter.delete('/:id', async (req, res) => {
  const existing = await ownTask(req.userId!, req.params.id as string);
  if (!existing) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  if (!(await canEdit(res, req.userId!, existing.homeId))) return;
  await prisma.maintenanceTask.delete({ where: { id: existing.id } });
  res.status(204).end();
});
