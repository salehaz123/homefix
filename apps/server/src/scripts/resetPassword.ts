// Gives an account a new password, when its owner forgot it. Run from apps/server:
//   npm run reset-password -- someone@example.com NewPassword123
// Only someone with access to the server and its .env can do this — there is no button for it in the app.
// Nobody can read the old password: the server keeps only a scrambled (hashed) copy of it.
import 'dotenv/config';

import { hashPassword } from '../lib/auth.js';
import { prisma } from '../lib/prisma.js';

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  const password = process.argv[3] ?? '';
  if (!email || !email.includes('@') || password.length < 8) {
    console.log('Usage: npm run reset-password -- someone@example.com NewPassword123  (at least 8 characters)');
    process.exitCode = 1;
    return;
  }
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.log(`No account with the email ${email}.`);
    process.exitCode = 1;
    return;
  }
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password) } });
  console.log(`Done! ${user.name} (${email}) can log in with the new password now.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
