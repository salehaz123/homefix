import { prisma } from './prisma.js';

/**
 * Returns the user's home. Every user gets one home automatically the first time
 * (later we can let users share it with other residents).
 */
export async function getOrCreateHome(userId: string) {
  const membership = await prisma.homeMember.findFirst({
    where: { userId },
    include: { home: true },
    orderBy: { joinedAt: 'asc' },
  });
  if (membership) return membership.home;

  return prisma.home.create({
    data: {
      name: 'My Home',
      members: { create: { userId, role: 'OWNER' } },
    },
  });
}

/** Ids of all homes the user belongs to — used to check access. */
export async function homeIdsOf(userId: string): Promise<string[]> {
  const rows = await prisma.homeMember.findMany({ where: { userId }, select: { homeId: true } });
  return rows.map((r) => r.homeId);
}
