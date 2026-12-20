import { randomInt } from 'node:crypto';

import { Router } from 'express';
import { z } from 'zod';

import { getOrCreateHome, roleIn } from '../lib/homes.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/requireAuth.js';

/**
 * Sharing a home with family: who is in it, invite codes, roles, and who did what.
 *
 * Every person has their own login. The owner makes a one-time code ("HF-7K2Q9P", valid 7 days)
 * and sends it (e.g. on WhatsApp); the other person enters it after signing up and joins the home
 * with the role chosen for them. Roles: OWNER (everything + who is in the home),
 * MEMBER (adds and changes appliances, tasks, repairs), VIEWER (can only look).
 */
export const homeRouter = Router();
homeRouter.use(requireAuth);

const INVITE_DAYS = 7;
const ROLES = ['OWNER', 'MEMBER', 'VIEWER'] as const;
// No 0/O or 1/I, so a code read out loud or copied by hand still works.
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newCode(): string {
  let code = 'HF-';
  for (let i = 0; i < 6; i++) code += CODE_LETTERS[randomInt(CODE_LETTERS.length)];
  return code;
}

/** Codes are typed by people: ignore spaces, dashes and small letters. */
export function normalizeCode(input: string): string {
  const letters = input.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^HF/, '');
  return `HF-${letters}`;
}

async function owners(homeId: string) {
  return prisma.homeMember.count({ where: { homeId, role: 'OWNER' } });
}

/** What happened lately in the home, and who did it. */
async function activity(homeId: string, take = 12) {
  const [logs, repairs] = await Promise.all([
    prisma.maintenanceLog.findMany({
      where: { task: { homeId } },
      orderBy: [{ loggedAt: { sort: 'desc', nulls: 'last' } }, { doneAt: 'desc' }],
      take,
      include: { doneBy: { select: { id: true, name: true } }, task: { select: { id: true, title: true, templateKey: true } } },
    }),
    prisma.repair.findMany({
      where: { appliance: { homeId } },
      orderBy: { createdAt: 'desc' },
      take,
      include: { reportedBy: { select: { id: true, name: true } }, appliance: { select: { name: true } } },
    }),
  ]);
  return [
    ...logs.map((l) => ({
      kind: 'TASK_DONE' as const,
      at: l.loggedAt ?? l.doneAt,
      exact: Boolean(l.loggedAt), // older records only know the day
      by: l.doneBy,
      title: l.task.title,
      templateKey: l.task.templateKey,
      link: `/maintenance/${l.task.id}`,
    })),
    ...repairs.map((r) => ({
      kind: 'REPAIR_REPORTED' as const,
      at: r.createdAt,
      exact: true,
      by: r.reportedBy,
      title: `${r.title} · ${r.appliance.name}`,
      templateKey: null,
      link: `/repairs/${r.id}`,
    })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, take);
}

// GET /api/home — my home, my role, who is in it, open invites (owners), my other homes, recent activity
homeRouter.get('/', async (req, res) => {
  const userId = req.userId!;
  const home = await getOrCreateHome(userId);
  const [members, myHomes, recent] = await Promise.all([
    prisma.homeMember.findMany({
      where: { homeId: home.id },
      orderBy: { joinedAt: 'asc' },
      include: { user: { select: { id: true, name: true, email: true } } },
    }),
    prisma.homeMember.findMany({
      where: { userId },
      orderBy: { joinedAt: 'asc' },
      include: { home: { select: { id: true, name: true, _count: { select: { members: true } } } } },
    }),
    activity(home.id),
  ]);
  const myRole = members.find((m) => m.userId === userId)?.role ?? 'VIEWER';
  const invites =
    myRole === 'OWNER'
      ? await prisma.homeInvite.findMany({
          where: { homeId: home.id, usedAt: null, expiresAt: { gt: new Date() } },
          orderBy: { createdAt: 'desc' },
          select: { code: true, role: true, expiresAt: true },
        })
      : [];

  // When each person last did something here.
  const lastSeen = new Map<string, Date>();
  for (const a of recent) if (a.by && a.exact && !lastSeen.has(a.by.id)) lastSeen.set(a.by.id, a.at);

  res.json({
    home: { id: home.id, name: home.name },
    myRole,
    members: members.map((m) => ({
      id: m.user.id,
      name: m.user.name,
      email: m.user.email,
      role: m.role,
      joinedAt: m.joinedAt,
      lastActivityAt: lastSeen.get(m.user.id) ?? null,
    })),
    invites,
    homes: myHomes.map((m) => ({
      id: m.home.id,
      name: m.home.name,
      role: m.role,
      members: m.home._count.members,
      active: m.home.id === home.id,
    })),
    activity: recent,
  });
});

// PATCH /api/home — rename the home (owners)
homeRouter.patch('/', async (req, res) => {
  const parsed = z.object({ name: z.string().trim().min(1).max(60) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT' });
    return;
  }
  const home = await getOrCreateHome(req.userId!);
  if ((await roleIn(req.userId!, home.id)) !== 'OWNER') {
    res.status(403).json({ error: 'OWNERS_ONLY' });
    return;
  }
  const updated = await prisma.home.update({ where: { id: home.id }, data: { name: parsed.data.name } });
  res.json({ home: { id: updated.id, name: updated.name } });
});

// POST /api/home/invites — make a join code (owners)
homeRouter.post('/invites', async (req, res) => {
  const parsed = z.object({ role: z.enum(ROLES).default('MEMBER') }).safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT' });
    return;
  }
  const home = await getOrCreateHome(req.userId!);
  if ((await roleIn(req.userId!, home.id)) !== 'OWNER') {
    res.status(403).json({ error: 'OWNERS_ONLY' });
    return;
  }
  const open = await prisma.homeInvite.count({ where: { homeId: home.id, usedAt: null, expiresAt: { gt: new Date() } } });
  if (open >= 10) {
    res.status(429).json({ error: 'TOO_MANY_INVITES' });
    return;
  }
  // A new random code; try again in the very rare case it is taken.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const invite = await prisma.homeInvite.create({
        data: {
          code: newCode(),
          homeId: home.id,
          role: parsed.data.role,
          createdById: req.userId!,
          expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000),
        },
        select: { code: true, role: true, expiresAt: true },
      });
      res.status(201).json({ invite });
      return;
    } catch {
      // code already used; try another
    }
  }
  res.status(500).json({ error: 'SERVER_ERROR' });
});

// DELETE /api/home/invites/:code — cancel a code (owners)
homeRouter.delete('/invites/:code', async (req, res) => {
  const home = await getOrCreateHome(req.userId!);
  if ((await roleIn(req.userId!, home.id)) !== 'OWNER') {
    res.status(403).json({ error: 'OWNERS_ONLY' });
    return;
  }
  await prisma.homeInvite.deleteMany({ where: { code: normalizeCode(String(req.params.code)), homeId: home.id } });
  res.status(204).end();
});

// POST /api/home/join — join a home with a code
homeRouter.post('/join', async (req, res) => {
  const parsed = z.object({ code: z.string().trim().min(4).max(20) }).safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_CODE' });
    return;
  }
  const userId = req.userId!;
  const code = normalizeCode(parsed.data.code);
  const previous = await getOrCreateHome(userId);

  const result = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'invite:' + code}))`;
    const invite = await tx.homeInvite.findUnique({ where: { code } });
    if (!invite || invite.usedAt || invite.expiresAt < new Date()) return { error: 'INVALID_CODE' as const };
    const already = await tx.homeMember.findUnique({ where: { homeId_userId: { homeId: invite.homeId, userId } } });
    if (already) return { error: 'ALREADY_MEMBER' as const };
    await tx.homeMember.create({ data: { homeId: invite.homeId, userId, role: invite.role } });
    await tx.homeInvite.update({ where: { code }, data: { usedAt: new Date(), usedById: userId } });
    await tx.user.update({ where: { id: userId }, data: { activeHomeId: invite.homeId } });
    return { homeId: invite.homeId };
  });
  if ('error' in result) {
    res.status(result.error === 'ALREADY_MEMBER' ? 409 : 404).json({ error: result.error });
    return;
  }

  // The empty home the user got at sign-up is no longer needed.
  const [appliances, tasks, others] = await Promise.all([
    prisma.appliance.count({ where: { homeId: previous.id } }),
    prisma.maintenanceTask.count({ where: { homeId: previous.id } }),
    prisma.homeMember.count({ where: { homeId: previous.id, userId: { not: userId } } }),
  ]);
  if (previous.id !== result.homeId && appliances === 0 && tasks === 0 && others === 0) {
    await prisma.home.delete({ where: { id: previous.id } });
  }

  const home = await prisma.home.findUniqueOrThrow({ where: { id: result.homeId } });
  res.json({ home: { id: home.id, name: home.name } });
});

// POST /api/home/switch — look at another home I belong to
homeRouter.post('/switch', async (req, res) => {
  const parsed = z.object({ homeId: z.string().min(1) }).safeParse(req.body ?? {});
  if (!parsed.success || !(await roleIn(req.userId!, parsed.data.homeId))) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  await prisma.user.update({ where: { id: req.userId! }, data: { activeHomeId: parsed.data.homeId } });
  res.status(204).end();
});

// PATCH /api/home/members/:userId — change someone's role (owners)
homeRouter.patch('/members/:userId', async (req, res) => {
  const parsed = z.object({ role: z.enum(ROLES) }).safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT' });
    return;
  }
  const home = await getOrCreateHome(req.userId!);
  if ((await roleIn(req.userId!, home.id)) !== 'OWNER') {
    res.status(403).json({ error: 'OWNERS_ONLY' });
    return;
  }
  const targetId = String(req.params.userId);
  const current = await roleIn(targetId, home.id);
  if (!current) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  // The home must always keep at least one owner.
  if (current === 'OWNER' && parsed.data.role !== 'OWNER' && (await owners(home.id)) <= 1) {
    res.status(409).json({ error: 'LAST_OWNER' });
    return;
  }
  await prisma.homeMember.update({ where: { homeId_userId: { homeId: home.id, userId: targetId } }, data: { role: parsed.data.role } });
  res.status(204).end();
});

// DELETE /api/home/members/:userId — remove someone (owners), or leave the home myself
homeRouter.delete('/members/:userId', async (req, res) => {
  const userId = req.userId!;
  const home = await getOrCreateHome(userId);
  const targetId = String(req.params.userId);
  const leaving = targetId === userId;
  if (!leaving && (await roleIn(userId, home.id)) !== 'OWNER') {
    res.status(403).json({ error: 'OWNERS_ONLY' });
    return;
  }
  const targetRole = await roleIn(targetId, home.id);
  if (!targetRole) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  if (targetRole === 'OWNER' && (await owners(home.id)) <= 1) {
    res.status(409).json({ error: 'LAST_OWNER' });
    return;
  }
  await prisma.$transaction([
    prisma.homeMember.delete({ where: { homeId_userId: { homeId: home.id, userId: targetId } } }),
    // Their tasks go back to "anyone".
    prisma.maintenanceTask.updateMany({ where: { homeId: home.id, assigneeId: targetId }, data: { assigneeId: null } }),
    prisma.user.updateMany({ where: { id: targetId, activeHomeId: home.id }, data: { activeHomeId: null } }),
  ]);
  // Someone with no home left gets a new empty one the next time they open the app.
  res.status(204).end();
});
