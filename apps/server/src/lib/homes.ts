import type { Response } from 'express';

import type { HomeRole } from '../generated/prisma/enums.js';
import { prisma } from './prisma.js';

/**
 * Homes: every user has at least one. A home can be shared with family members,
 * each with a role: OWNER (everything + who is in the home), MEMBER (adds and changes things),
 * VIEWER (can only look).
 */

/**
 * The home the user is looking at: the one they chose last (after joining a shared home),
 * otherwise their first home. Every user gets exactly one home automatically.
 *
 * Several requests can arrive at the same moment for a brand-new user (the home page loads
 * appliances, tasks and repairs together). A database lock per user makes them wait for each other,
 * so only the first one creates the home and the others find it.
 */
export async function getOrCreateHome(userId: string) {
  const existing = await currentHome(userId);
  if (existing) return existing;

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'home:' + userId}))`;
    const found = await tx.homeMember.findFirst({
      where: { userId },
      include: { home: true },
      orderBy: { joinedAt: 'asc' },
    });
    if (found) return found.home;
    return tx.home.create({
      data: {
        name: 'My Home',
        members: { create: { userId, role: 'OWNER' } },
      },
    });
  });
}

async function currentHome(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { activeHomeId: true } });
  if (user?.activeHomeId) {
    const chosen = await prisma.homeMember.findUnique({
      where: { homeId_userId: { homeId: user.activeHomeId, userId } },
      include: { home: true },
    });
    if (chosen) return chosen.home;
  }
  const first = await prisma.homeMember.findFirst({
    where: { userId },
    include: { home: true },
    orderBy: { joinedAt: 'asc' },
  });
  return first?.home ?? null;
}

/** Ids of all homes the user belongs to — used to check access. */
export async function homeIdsOf(userId: string): Promise<string[]> {
  const rows = await prisma.homeMember.findMany({ where: { userId }, select: { homeId: true } });
  return rows.map((r) => r.homeId);
}

/** The user's role in a home, or null if they are not in it. */
export async function roleIn(userId: string, homeId: string): Promise<HomeRole | null> {
  const member = await prisma.homeMember.findUnique({ where: { homeId_userId: { homeId, userId } }, select: { role: true } });
  return member?.role ?? null;
}

/**
 * Checks the user may change things in this home (owners and members, not viewers).
 * If not, answers 403 READ_ONLY and returns false.
 */
export async function canEdit(res: Response, userId: string, homeId: string): Promise<boolean> {
  const role = await roleIn(userId, homeId);
  if (role === 'OWNER' || role === 'MEMBER') return true;
  res.status(403).json({ error: 'READ_ONLY' });
  return false;
}
