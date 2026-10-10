// Diagnostic DB : qui possède quoi.
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const tables = await prisma.$queryRawUnsafe<{ tablename: string; tableowner: string }[]>(
    `SELECT tablename, tableowner FROM pg_tables WHERE schemaname = 'public'`,
  );
  console.log(`Tables totales dans public : ${tables.length}`);
  const byOwner = new Map<string, string[]>();
  for (const t of tables) {
    if (!byOwner.has(t.tableowner)) byOwner.set(t.tableowner, []);
    byOwner.get(t.tableowner)!.push(t.tablename);
  }
  for (const [owner, list] of byOwner) {
    console.log(`  ${owner} (${list.length}) : ${list.slice(0, 8).join(', ')}${list.length > 8 ? ', ...' : ''}`);
  }
  const me = await prisma.$queryRawUnsafe<{ current_user: string }[]>(`SELECT CURRENT_USER`);
  console.log(`\nCurrent user Prisma : ${me[0].current_user}`);
}
main().finally(() => prisma.$disconnect());
