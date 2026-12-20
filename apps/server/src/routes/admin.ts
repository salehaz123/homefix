import { Router } from 'express';
import { z } from 'zod';

import { Prisma } from '../generated/prisma/client.js';
import { DEFAULT_MODEL } from '../lib/assistant.js';
import { prisma } from '../lib/prisma.js';
import { deleteStoredFile } from '../lib/storage.js';
import { requireAdmin, requireAuth } from '../middleware/requireAuth.js';

/**
 * The admin dashboard. Admins see numbers about the whole app, the list of users,
 * reports sent from the app, and a log of what admins did.
 * Privacy: admins see how many appliances or repairs someone has, never what they are.
 */
export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

const DAY = 86_400_000;
const CHART_DAYS = 14;
const PAGE_SIZE = 20;

/** Rough AI price in US dollars per million tokens (set AI_PRICE_IN / AI_PRICE_OUT to match your model). */
const price = () => ({
  input: Number(process.env.AI_PRICE_IN ?? 3),
  output: Number(process.env.AI_PRICE_OUT ?? 15),
});

const startOfTodayUtc = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

/** [{ date: "2026-12-05", count: 3 }, …] for the last CHART_DAYS days, oldest first, empty days included. */
function perDay(dates: Date[]) {
  const today = startOfTodayUtc().getTime();
  const days = Array.from({ length: CHART_DAYS }, (_, i) => ({
    date: new Date(today - (CHART_DAYS - 1 - i) * DAY).toISOString().slice(0, 10),
    count: 0,
  }));
  for (const d of dates) {
    const day = days.find((x) => x.date === d.toISOString().slice(0, 10));
    if (day) day.count++;
  }
  return days;
}

const userCard = { id: true, name: true, email: true, role: true, language: true, disabledAt: true, lastActiveAt: true, createdAt: true } as const;

type LogRow = Prisma.AdminLogGetPayload<{ include: { admin: { select: { name: true } } } }>;
const toLogEntry = (l: LogRow) => ({
  id: l.id,
  action: l.action,
  targetUserId: l.targetUserId,
  targetEmail: l.targetEmail,
  details: l.details,
  createdAt: l.createdAt,
  admin: l.admin?.name ?? null,
});

const inHomesOf = (userId: string) => ({ home: { members: { some: { userId } } } });

async function logAction(
  adminId: string,
  action: string,
  target: { id: string; email: string } | null,
  details?: Record<string, unknown>,
) {
  await prisma.adminLog.create({
    data: {
      adminId,
      action,
      targetUserId: target?.id ?? null,
      targetEmail: target?.email ?? null,
      details: (details ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  });
}

// GET /api/admin/overview — the numbers on the dashboard
adminRouter.get('/overview', async (_req, res) => {
  const now = Date.now();
  const since = (days: number) => new Date(now - days * DAY);
  const chartStart = new Date(startOfTodayUtc().getTime() - (CHART_DAYS - 1) * DAY);

  const [
    users,
    admins,
    disabled,
    new7,
    new30,
    active1,
    active7,
    homes,
    appliances,
    byCategory,
    tasks,
    overdue,
    repairsByStatus,
    repairCost,
    documents,
    ai30,
    aiToday,
    aiAll,
    feedbackNew,
    feedbackTotal,
    signupDates,
    aiDates,
    repairDates,
    recentUsers,
    recentLog,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: 'ADMIN' } }),
    prisma.user.count({ where: { disabledAt: { not: null } } }),
    prisma.user.count({ where: { createdAt: { gte: since(7) } } }),
    prisma.user.count({ where: { createdAt: { gte: since(30) } } }),
    prisma.user.count({ where: { lastActiveAt: { gte: since(1) } } }),
    prisma.user.count({ where: { lastActiveAt: { gte: since(7) } } }),
    prisma.home.count(),
    prisma.appliance.count({ where: { archivedAt: null } }),
    prisma.appliance.groupBy({ by: ['category'], where: { archivedAt: null }, _count: { _all: true } }),
    prisma.maintenanceTask.count({ where: { isActive: true } }),
    prisma.maintenanceTask.count({ where: { isActive: true, nextDueAt: { lt: startOfTodayUtc() } } }),
    prisma.repair.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.repair.aggregate({ _sum: { cost: true } }),
    prisma.document.aggregate({ _count: { _all: true }, _sum: { size: true } }),
    prisma.aiUsage.aggregate({ where: { createdAt: { gte: since(30) } }, _count: { _all: true }, _sum: { inputTokens: true, outputTokens: true } }),
    prisma.aiUsage.count({ where: { createdAt: { gte: startOfTodayUtc() } } }),
    prisma.aiUsage.count(),
    prisma.feedback.count({ where: { status: 'NEW' } }),
    prisma.feedback.count(),
    prisma.user.findMany({ where: { createdAt: { gte: chartStart } }, select: { createdAt: true } }),
    prisma.aiUsage.findMany({ where: { createdAt: { gte: chartStart } }, select: { createdAt: true } }),
    prisma.repair.findMany({ where: { reportedAt: { gte: chartStart } }, select: { reportedAt: true } }),
    prisma.user.findMany({ orderBy: { createdAt: 'desc' }, take: 5, select: userCard }),
    prisma.adminLog.findMany({ orderBy: { createdAt: 'desc' }, take: 5, include: { admin: { select: { name: true } } } }),
  ]);

  const statusCount = (s: 'OPEN' | 'IN_PROGRESS' | 'FIXED') => repairsByStatus.find((r) => r.status === s)?._count._all ?? 0;
  const inTokens = ai30._sum.inputTokens ?? 0;
  const outTokens = ai30._sum.outputTokens ?? 0;
  const p = price();

  res.json({
    users: { total: users, admins, disabled, new7, new30, active1, active7 },
    homes,
    appliances: {
      total: appliances,
      byCategory: byCategory
        .map((c) => ({ category: c.category, count: c._count._all }))
        .sort((a, b) => b.count - a.count),
    },
    tasks: { total: tasks, overdue },
    repairs: {
      open: statusCount('OPEN'),
      inProgress: statusCount('IN_PROGRESS'),
      fixed: statusCount('FIXED'),
      totalCost: Number(repairCost._sum.cost ?? 0),
    },
    documents: { total: documents._count._all, bytes: documents._sum.size ?? 0 },
    ai: {
      configured: Boolean(process.env.ANTHROPIC_API_KEY),
      model: process.env.AI_MODEL || DEFAULT_MODEL,
      requestsToday: aiToday,
      requests30: ai30._count._all,
      requestsTotal: aiAll,
      inputTokens30: inTokens,
      outputTokens30: outTokens,
      estimatedCost30: Math.round(((inTokens * p.input + outTokens * p.output) / 1_000_000) * 100) / 100,
    },
    feedback: { new: feedbackNew, total: feedbackTotal },
    charts: {
      signups: perDay(signupDates.map((u) => u.createdAt)),
      aiRequests: perDay(aiDates.map((a) => a.createdAt)),
      repairs: perDay(repairDates.map((r) => r.reportedAt)),
    },
    recentUsers,
    recentLog: recentLog.map(toLogEntry),
  });
});

// GET /api/admin/system — is everything running?
adminRouter.get('/system', async (_req, res) => {
  const started = performance.now();
  await prisma.$queryRaw`SELECT 1`;
  const dbMs = Math.round(performance.now() - started);
  res.json({
    server: 'ok',
    dbMs,
    uptimeSeconds: Math.round(process.uptime()),
    node: process.version,
    aiConfigured: Boolean(process.env.ANTHROPIC_API_KEY),
    aiModel: process.env.AI_MODEL || DEFAULT_MODEL,
    serverTime: new Date().toISOString(),
  });
});

const listSchema = z.object({
  q: z.string().trim().max(100).optional(),
  filter: z.enum(['all', 'admins', 'disabled', 'inactive', 'new']).default('all'),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});


// GET /api/admin/users?q=&filter=&page= — everyone who signed up
adminRouter.get('/users', async (req, res) => {
  const parsed = listSchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT' });
    return;
  }
  const { q, filter, page } = parsed.data;
  const where: Prisma.UserWhereInput = {
    ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }] } : {}),
    ...(filter === 'admins' ? { role: 'ADMIN' } : {}),
    ...(filter === 'disabled' ? { disabledAt: { not: null } } : {}),
    ...(filter === 'new' ? { createdAt: { gte: new Date(Date.now() - 7 * DAY) } } : {}),
    ...(filter === 'inactive'
      ? { OR: [{ lastActiveAt: null }, { lastActiveAt: { lt: new Date(Date.now() - 30 * DAY) } }] }
      : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({ where, select: userCard, orderBy: { createdAt: 'desc' }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
  ]);

  const users = await Promise.all(
    rows.map(async (u) => {
      const [appliances, repairs, aiRequests] = await Promise.all([
        prisma.appliance.count({ where: { ...inHomesOf(u.id), archivedAt: null } }),
        prisma.repair.count({ where: { appliance: inHomesOf(u.id) } }),
        prisma.aiUsage.count({ where: { userId: u.id } }),
      ]);
      return { ...u, counts: { appliances, repairs, aiRequests } };
    }),
  );

  res.json({ users, total, page, pageSize: PAGE_SIZE });
});

/** One CSV cell: quoted, and safe to open in Excel (no formulas from user text). */
const csvCell = (v: unknown) => {
  let text = v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 16).replace('T', ' ') : String(v);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

// GET /api/admin/users/export — every user as a CSV file (opens in Excel / Google Sheets)
adminRouter.get('/users/export', async (req, res) => {
  const users = await prisma.user.findMany({ select: userCard, orderBy: { createdAt: 'desc' } });
  const rows = await Promise.all(
    users.map(async (u) => {
      const [appliances, repairs, aiRequests] = await Promise.all([
        prisma.appliance.count({ where: { ...inHomesOf(u.id), archivedAt: null } }),
        prisma.repair.count({ where: { appliance: inHomesOf(u.id) } }),
        prisma.aiUsage.count({ where: { userId: u.id } }),
      ]);
      return [
        u.name,
        u.email,
        u.role,
        u.disabledAt ? 'DISABLED' : 'ACTIVE',
        u.createdAt,
        u.lastActiveAt,
        u.language,
        appliances,
        repairs,
        aiRequests,
      ];
    }),
  );
  const header = ['Name', 'Email', 'Role', 'Status', 'Joined', 'Last active', 'Language', 'Appliances', 'Repairs', 'AI questions'];
  // The BOM at the start lets Excel show Arabic and Hebrew names correctly.
  const csv = '\uFEFF' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
  await logAction(req.userId!, 'EXPORT_USERS', null, { count: users.length });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="homefix-users-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(csv);
});

// GET /api/admin/users/:id — one user: numbers only, plus what admins did to this account
adminRouter.get('/users/:id', async (req, res) => {
  const id = req.params.id as string;
  const user = await prisma.user.findUnique({ where: { id }, select: userCard });
  if (!user) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  const today = startOfTodayUtc();
  const [homes, appliances, rooms, tasks, overdue, repairs, openRepairs, documents, aiRequests, ai30, chatMessages, nightChecks, feedback, log] =
    await Promise.all([
      prisma.homeMember.count({ where: { userId: id } }),
      prisma.appliance.count({ where: { ...inHomesOf(id), archivedAt: null } }),
      prisma.appliance.findMany({ where: { ...inHomesOf(id), room: { not: null } }, select: { room: true }, distinct: ['room'] }),
      prisma.maintenanceTask.count({ where: { ...inHomesOf(id), isActive: true } }),
      prisma.maintenanceTask.count({ where: { ...inHomesOf(id), isActive: true, nextDueAt: { lt: today } } }),
      prisma.repair.count({ where: { appliance: inHomesOf(id) } }),
      prisma.repair.count({ where: { appliance: inHomesOf(id), status: { not: 'FIXED' } } }),
      prisma.document.aggregate({ where: { appliance: inHomesOf(id) }, _count: { _all: true }, _sum: { size: true } }),
      prisma.aiUsage.count({ where: { userId: id } }),
      prisma.aiUsage.count({ where: { userId: id, createdAt: { gte: new Date(Date.now() - 30 * DAY) } } }),
      prisma.chatMessage.count({ where: { userId: id } }),
      prisma.nightCheck.count({ where: { userId: id } }),
      prisma.feedback.findMany({
        where: { userId: id },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { id: true, kind: true, message: true, status: true, createdAt: true },
      }),
      prisma.adminLog.findMany({
        where: { targetUserId: id },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: { admin: { select: { name: true } } },
      }),
    ]);

  res.json({
    user: {
      ...user,
      isYou: id === req.userId,
      counts: {
        homes,
        appliances,
        rooms: rooms.length,
        tasks,
        overdue,
        repairs,
        openRepairs,
        documents: documents._count._all,
        documentBytes: documents._sum.size ?? 0,
        aiRequests,
        aiRequests30: ai30,
        chatMessages,
        nightChecks,
      },
      feedback,
      log: log.map(toLogEntry),
    },
  });
});

const changeSchema = z
  .object({ role: z.enum(['USER', 'ADMIN']).optional(), disabled: z.boolean().optional() })
  .refine((v) => v.role !== undefined || v.disabled !== undefined);

// PATCH /api/admin/users/:id — make / remove admin, disable / enable the account
adminRouter.patch('/users/:id', async (req, res) => {
  const id = req.params.id as string;
  const parsed = changeSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT' });
    return;
  }
  // An admin can't lock themselves out (this also means there is always at least one admin).
  if (id === req.userId) {
    res.status(400).json({ error: 'CANNOT_CHANGE_SELF' });
    return;
  }
  const target = await prisma.user.findUnique({ where: { id }, select: { id: true, email: true, role: true, disabledAt: true } });
  if (!target) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }

  const { role, disabled } = parsed.data;
  const data: Prisma.UserUpdateInput = {};
  const actions: string[] = [];
  if (role && role !== target.role) {
    data.role = role;
    actions.push(role === 'ADMIN' ? 'MAKE_ADMIN' : 'REMOVE_ADMIN');
  }
  if (disabled !== undefined && disabled !== Boolean(target.disabledAt)) {
    data.disabledAt = disabled ? new Date() : null;
    actions.push(disabled ? 'DISABLE' : 'ENABLE');
  }

  const user = await prisma.user.update({ where: { id }, data, select: userCard });
  for (const action of actions) await logAction(req.userId!, action, target);
  res.json({ user });
});

// DELETE /api/admin/users/:id — remove an account with its home (if nobody else lives there) and its files
adminRouter.delete('/users/:id', async (req, res) => {
  const id = req.params.id as string;
  if (id === req.userId) {
    res.status(400).json({ error: 'CANNOT_CHANGE_SELF' });
    return;
  }
  const target = await prisma.user.findUnique({ where: { id }, select: { id: true, email: true, name: true } });
  if (!target) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }

  // Homes only this user lives in go too; shared homes stay for the other members.
  const memberships = await prisma.homeMember.findMany({
    where: { userId: id },
    select: { homeId: true, home: { select: { _count: { select: { members: true } } } } },
  });
  const ownHomes = memberships.filter((m) => m.home._count.members === 1).map((m) => m.homeId);

  const [docs, chatImages] = await Promise.all([
    prisma.document.findMany({
      where: { OR: [{ appliance: { homeId: { in: ownHomes } } }, { repair: { appliance: { homeId: { in: ownHomes } } } }] },
      select: { url: true },
    }),
    prisma.chatMessage.findMany({ where: { userId: id, imageKey: { not: null } }, select: { imageKey: true } }),
  ]);

  await prisma.$transaction([prisma.home.deleteMany({ where: { id: { in: ownHomes } } }), prisma.user.delete({ where: { id } })]);
  await Promise.all([...docs.map((d) => deleteStoredFile(d.url)), ...chatImages.map((m) => deleteStoredFile(m.imageKey!))]);
  await logAction(req.userId!, 'DELETE_USER', { id: target.id, email: target.email }, { name: target.name, homesDeleted: ownHomes.length });
  res.status(204).end();
});

const feedbackQuery = z.object({ status: z.enum(['ALL', 'NEW', 'IN_PROGRESS', 'DONE']).default('ALL') });

// GET /api/admin/feedback?status= — reports sent from the app
adminRouter.get('/feedback', async (req, res) => {
  const parsed = feedbackQuery.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT' });
    return;
  }
  const { status } = parsed.data;
  const [items, counts] = await Promise.all([
    prisma.feedback.findMany({
      where: status === 'ALL' ? {} : { status },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { user: { select: { id: true, name: true, email: true } } },
    }),
    prisma.feedback.groupBy({ by: ['status'], _count: { _all: true } }),
  ]);
  const count = (s: string) => counts.find((c) => c.status === s)?._count._all ?? 0;
  res.json({
    feedback: items,
    counts: { NEW: count('NEW'), IN_PROGRESS: count('IN_PROGRESS'), DONE: count('DONE') },
  });
});

const feedbackChange = z
  .object({
    status: z.enum(['NEW', 'IN_PROGRESS', 'DONE']).optional(),
    adminNote: z.string().trim().max(1000).nullable().optional(),
  })
  .refine((v) => v.status !== undefined || v.adminNote !== undefined);

// PATCH /api/admin/feedback/:id — mark a report as being handled / done, add a note
adminRouter.patch('/feedback/:id', async (req, res) => {
  const parsed = feedbackChange.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT' });
    return;
  }
  const id = req.params.id as string;
  const existing = await prisma.feedback.findUnique({ where: { id }, include: { user: { select: { id: true, email: true } } } });
  if (!existing) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  const { status, adminNote } = parsed.data;
  const feedback = await prisma.feedback.update({
    where: { id },
    data: { status, adminNote: adminNote === undefined ? undefined : adminNote || null },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  const target = existing.user ? { id: existing.user.id, email: existing.user.email } : null;
  if (status && status !== existing.status) await logAction(req.userId!, 'FEEDBACK_STATUS', target, { feedbackId: id, status });
  if (adminNote !== undefined && (adminNote || null) !== existing.adminNote) {
    await logAction(req.userId!, 'FEEDBACK_NOTE', target, { feedbackId: id });
  }
  res.json({ feedback });
});

// GET /api/admin/log — what admins did, newest first
adminRouter.get('/log', async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  const rows = await prisma.adminLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: { admin: { select: { name: true } } },
  });
  res.json({ log: rows.map(toLogEntry) });
});
