import 'dotenv/config';

import { prisma } from '../lib/prisma.js';

/**
 * One-time clean-up: some users got two or three homes when they signed up
 * (the home page asked for several things at once). The app always uses the user's first home,
 * so this moves anything that ended up in the extra homes into the first one, then removes the extras.
 * Only homes made within the same minute at sign-up count; a home shared with other people is never touched.
 *
 *   npm run fix-homes            → shows what it would do
 *   npm run fix-homes -- --apply → does it
 */
async function main() {
  const apply = process.argv.includes('--apply');
  const users = await prisma.user.findMany({
    where: { memberships: { some: {} } },
    select: { id: true, email: true, memberships: { orderBy: { joinedAt: 'asc' }, select: { homeId: true, joinedAt: true } } },
  });

  let removed = 0;
  for (const user of users) {
    if (user.memberships.length < 2) continue;
    const [first, ...rest] = user.memberships;
    const keep = first.homeId;
    // Only homes made in the same minute as the first one are sign-up duplicates
    // (a home joined later with a code is a real second home).
    const extras = rest.filter((h) => h.joinedAt.getTime() - first.joinedAt.getTime() < 60_000).map((h) => h.homeId);
    for (const homeId of extras) {
      const members = await prisma.homeMember.count({ where: { homeId } });
      if (members > 1) {
        console.log(`${user.email}: home ${homeId} is shared with others, left as it is`);
        continue;
      }
      const [appliances, tasks] = await Promise.all([
        prisma.appliance.count({ where: { homeId } }),
        prisma.maintenanceTask.count({ where: { homeId } }),
      ]);
      console.log(`${user.email}: extra home ${homeId} (${appliances} appliances, ${tasks} tasks) → moved into ${keep}`);
      if (apply) {
        await prisma.$transaction([
          prisma.appliance.updateMany({ where: { homeId }, data: { homeId: keep } }),
          prisma.maintenanceTask.updateMany({ where: { homeId }, data: { homeId: keep } }),
          prisma.home.delete({ where: { id: homeId } }),
        ]);
      }
      removed++;
    }
  }
  console.log(
    removed === 0
      ? 'All good: every user has one home.'
      : apply
        ? `Done: removed ${removed} extra home(s).`
        : `Found ${removed} extra home(s). Run again with --apply to fix them.`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
