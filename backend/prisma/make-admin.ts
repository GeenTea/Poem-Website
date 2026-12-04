/**
 * Выдаёт пользователю роль ADMIN. Нужен один раз — чтобы появился первый админ
 * (дальше роли раздаёт сам админ на странице /moderation/team).
 *
 * Запуск:  pnpm make-admin you@example.com
 * Против прод-базы — как демо-сид: сначала $env:DATABASE_URL="<DATABASE_PUBLIC_URL>".
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from 'generated/prisma/client';

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error('Usage: pnpm make-admin <email>');
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

async function main() {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, username: true, role: true } });
  if (!user) {
    console.error(`No user with email ${email}`);
    process.exitCode = 1;
    return;
  }
  if (user.role === 'ADMIN') {
    console.log(`@${user.username} is already an admin.`);
    return;
  }
  await prisma.user.update({ where: { id: user.id }, data: { role: 'ADMIN' } });
  console.log(`@${user.username}: ${user.role} → ADMIN`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
