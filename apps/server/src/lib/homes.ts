import { prisma } from './prisma.js';

/**
 * Returns the user's home. Every user gets exactly one home automatically
 * (at sign-up; later we can let users share it with other residents).
 *
 * Several requests can arrive at the same moment for a brand-new user (the home page loads
 * appliances, tasks and repairs together). A database lock per user makes them wait for each other,
 * so only the first one creates the home and the others find it.
 */
export async function getOrCreateHome(userId: string) {
  const existing = await firstHome(userId);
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

async function firstHome(userId: string) {
  const membership = await prisma.homeMember.findFirst({
    where: { userId },
    include: { home: true },
    orderBy: { joinedAt: 'asc' },
  });
  return membership?.home ?? null;
}

/** Ids of all homes the user belongs to — used to check access. */
export async function homeIdsOf(userId: string): Promise<string[]> {
  const rows = await prisma.homeMember.findMany({ where: { userId }, select: { homeId: true } });
  return rows.map((r) => r.homeId);
}
