import { randomUUID } from 'node:crypto';
import request from 'supertest';

import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { deleteStoredFile } from '../src/lib/storage.js';

export const app = createApp();

const createdEmails: string[] = [];

/** Registers a fresh test user and returns its token. */
export async function newUser(name = 'Test User') {
  const email = `test-${randomUUID()}@homefix.test`;
  createdEmails.push(email);
  const res = await request(app).post('/api/auth/register').send({ name, email, password: 'password123' });
  return { email, token: res.body.token as string, id: res.body.user.id as string };
}

/** Removes everything the tests created (homes are deleted with their appliances and files). */
export async function cleanup() {
  const users = await prisma.user.findMany({ where: { email: { in: createdEmails } }, select: { id: true } });
  const userIds = users.map((u) => u.id);
  const docs = await prisma.document.findMany({
    where: { appliance: { home: { members: { some: { userId: { in: userIds } } } } } },
    select: { url: true },
  });
  await Promise.all(docs.map((d) => deleteStoredFile(d.url)));
  // Test questions to the AI, test reports and test admin actions must not show on the real admin dashboard.
  await prisma.aiUsage.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.feedback.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.adminLog.deleteMany({ where: { OR: [{ adminId: { in: userIds } }, { targetUserId: { in: userIds } }] } });
  await prisma.home.deleteMany({ where: { members: { some: { userId: { in: userIds } } } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.$disconnect();
}
