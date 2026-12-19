// Makes an existing account an admin (or takes it back). Run from apps/server:
//   npm run make-admin -- you@example.com
//   npm run make-admin -- you@example.com --remove
// Only someone with access to the server and its .env can do this — there is no button for it in the app.
import 'dotenv/config';

import { prisma } from '../lib/prisma.js';

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  const remove = process.argv.includes('--remove');
  if (!email || !email.includes('@')) {
    console.log('Usage: npm run make-admin -- someone@example.com [--remove]');
    process.exitCode = 1;
    return;
  }
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.log(`No account with the email ${email}. Sign up in the app first, then run this again.`);
    process.exitCode = 1;
    return;
  }
  await prisma.user.update({ where: { id: user.id }, data: { role: remove ? 'USER' : 'ADMIN' } });
  console.log(remove ? `${user.name} (${email}) is no longer an admin.` : `Done! ${user.name} (${email}) is now an admin.`);
  console.log('Log out and log in again in the app to see the admin pages.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
