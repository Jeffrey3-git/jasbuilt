// Usage: pnpm --filter @jasbuilt/api set-role <username> [ADMIN|USER]
// There is deliberately no API for this: only someone with database access can
// create an admin.
import 'dotenv/config';
import { prisma } from '../src/prisma/client.js';

const [username, role = 'ADMIN'] = process.argv.slice(2);

if (!username || !['ADMIN', 'USER'].includes(role)) {
  console.error('Usage: set-role <username> [ADMIN|USER]');
  process.exitCode = 1;
} else {
  const { count } = await prisma.user.updateMany({ where: { username }, data: { role } });
  if (count) {
    console.log(`@${username} is now ${role}.`);
  } else {
    console.error(`No user called "${username}" in this database.`);
    process.exitCode = 1;
  }
}

await prisma.$disconnect();
