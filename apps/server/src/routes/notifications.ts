import { Router, type Request } from 'express';
import { z } from 'zod';

import { getOrCreateHome } from '../lib/homes.js';
import { isNightCheckDone, NIGHT_ITEMS, wantedNotifications } from '../lib/notifications.js';
import { prisma } from '../lib/prisma.js';
import { dateString } from '../lib/validation.js';
import { requireAuth } from '../middleware/requireAuth.js';

/**
 * Notifications: warranty ending, maintenance due, and the evening safety check.
 * They are worked out from the home's data every time the app asks, so they are never out of date.
 */
export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

const timeString = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/**
 * The user's own date and time. The app sends them (?today=2026-12-07&time=22:15)
 * because "tonight" depends on where the user lives; without them we use the server clock.
 */
export function userClock(req: Request) {
  const now = new Date().toISOString();
  const today = dateString.safeParse(req.query.today);
  const time = timeString.safeParse(req.query.time);
  const day = today.success ? today.data : new Date(`${now.slice(0, 10)}T00:00:00.000Z`);
  return {
    today: day.toISOString().slice(0, 10),
    date: day,
    time: time.success ? time.data : now.slice(11, 16),
  };
}

/** The user's settings (created with the defaults the first time). */
export function getSettings(userId: string) {
  return prisma.notificationSettings.upsert({ where: { userId }, create: { userId }, update: {} });
}

/** Brings the stored notifications in line with the home's data right now. */
export async function syncNotifications(userId: string, clock: ReturnType<typeof userClock>) {
  const homeIds = [(await getOrCreateHome(userId)).id]; // the home the user is looking at
  const [settings, appliances, tasks, check] = await Promise.all([
    getSettings(userId),
    prisma.appliance.findMany({
      where: { archivedAt: null, homeId: { in: homeIds }, warrantyUntil: { not: null } },
      select: { id: true, warrantyUntil: true },
    }),
    prisma.maintenanceTask.findMany({
      where: { homeId: { in: homeIds }, isActive: true },
      select: { id: true, nextDueAt: true },
    }),
    prisma.nightCheck.findUnique({ where: { userId_date: { userId, date: clock.date } } }),
  ]);

  const wanted = wantedNotifications({
    today: clock.today,
    time: clock.time,
    settings,
    appliances,
    tasks,
    nightCheckDone: isNightCheckDone(check?.items ?? [], settings.nightItems),
  });

  // Remove what no longer applies (task done, warranty date changed...), add what is new.
  // A notification the user dismissed keeps its row, so it does not come back.
  await prisma.$transaction([
    prisma.notification.deleteMany({ where: { userId, key: { notIn: wanted.map((w) => w.key) } } }),
    prisma.notification.createMany({
      data: wanted.map((w) => ({
        userId,
        kind: w.kind,
        key: w.key,
        dueDate: new Date(`${w.dueDate}T00:00:00.000Z`),
        applianceId: w.applianceId ?? null,
        taskId: w.taskId ?? null,
      })),
      skipDuplicates: true,
    }),
  ]);
}

const activeWhere = (userId: string) => ({ userId, dismissedAt: null });

// GET /api/notifications — the list (newest and unread first)
notificationsRouter.get('/', async (req, res) => {
  const userId = req.userId!;
  await syncNotifications(userId, userClock(req));
  const notifications = await prisma.notification.findMany({
    where: activeWhere(userId),
    include: {
      appliance: { select: { id: true, name: true, category: true, warrantyUntil: true } },
      task: {
        select: { id: true, title: true, templateKey: true, nextDueAt: true, appliance: { select: { name: true } } },
      },
    },
    orderBy: [{ readAt: { sort: 'asc', nulls: 'first' } }, { dueDate: 'desc' }, { createdAt: 'desc' }],
  });
  const unread = notifications.filter((n) => !n.readAt).length;
  res.json({ notifications, unread });
});

// GET /api/notifications/count — just the number for the bell
notificationsRouter.get('/count', async (req, res) => {
  const userId = req.userId!;
  await syncNotifications(userId, userClock(req));
  const unread = await prisma.notification.count({ where: { ...activeWhere(userId), readAt: null } });
  res.json({ unread });
});

// POST /api/notifications/read-all
notificationsRouter.post('/read-all', async (req, res) => {
  await prisma.notification.updateMany({
    where: { ...activeWhere(req.userId!), readAt: null },
    data: { readAt: new Date() },
  });
  res.status(204).end();
});

const settingsSchema = z.object({
  warranty: z.boolean(),
  maintenance: z.boolean(),
  nightCheck: z.boolean(),
  nightCheckTime: timeString,
  nightItems: z
    .array(z.enum(NIGHT_ITEMS))
    .min(1)
    .transform((items) => [...new Set(items)]),
});

// GET /api/notifications/settings
notificationsRouter.get('/settings', async (req, res) => {
  res.json({ settings: await getSettings(req.userId!) });
});

// PUT /api/notifications/settings
notificationsRouter.put('/settings', async (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT', details: parsed.error.issues });
    return;
  }
  const userId = req.userId!;
  const settings = await prisma.notificationSettings.upsert({
    where: { userId },
    create: { userId, ...parsed.data },
    update: parsed.data,
  });
  res.json({ settings });
});

/** Only the user's own notifications can be changed. */
async function ownNotification(userId: string, id: string) {
  return prisma.notification.findFirst({ where: { id, userId } });
}

// POST /api/notifications/:id/read
notificationsRouter.post('/:id/read', async (req, res) => {
  const n = await ownNotification(req.userId!, req.params.id as string);
  if (!n) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  await prisma.notification.update({ where: { id: n.id }, data: { readAt: n.readAt ?? new Date() } });
  res.status(204).end();
});

// POST /api/notifications/:id/dismiss — hide it (it will not come back for the same event)
notificationsRouter.post('/:id/dismiss', async (req, res) => {
  const n = await ownNotification(req.userId!, req.params.id as string);
  if (!n) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  const now = new Date();
  await prisma.notification.update({ where: { id: n.id }, data: { dismissedAt: now, readAt: n.readAt ?? now } });
  res.status(204).end();
});
