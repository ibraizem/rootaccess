// Script de récupération DB CRM bloquée en état mid-migration.
//
// Problème typique : Prisma `db push` lève P1014 "Account does not exist"
// parce qu'il manque des tables (typiquement après un changement majeur de
// schema sans migrate) ET sa table de tracking `_prisma_migrations` est aussi
// manquante → boucle qui ne se débloque pas via `db push --force-reset`.
//
// Solution : drop tout ce que l'user Prisma POSSÈDE (sans toucher au schema
// public lui-même qui appartient au superuser postgres), puis re-push.
//
// Usage :
//   cd crm-backend
//   bun run scripts/drop-owned-tables.ts
//   bun run prisma db push
//   bun run scripts/create-superadmin.ts   # ou équivalent pour recréer le compte

import { PrismaClient } from '@prisma/client';

async function main() {
  const prisma = new PrismaClient();
  try {
    // 1. Liste les tables owned by current_user dans le schema public
    const tables = await prisma.$queryRawUnsafe<{ tablename: string }[]>(
      `SELECT tablename FROM pg_tables
         WHERE schemaname = 'public' AND tableowner = CURRENT_USER`,
    );
    console.log(`Tables owned by current user : ${tables.length}`);

    // 2. Drop dans une transaction CASCADE pour gérer les FK
    if (tables.length > 0) {
      const dropList = tables
        .map(({ tablename }) => `"${tablename}"`)
        .join(', ');
      await prisma.$executeRawUnsafe(`DROP TABLE IF EXISTS ${dropList} CASCADE`);
      console.log(`✓ Dropped : ${tables.map((t) => t.tablename).join(', ')}`);
    } else {
      console.log('Aucune table à drop.');
    }

    // 3. Drop les enum types du schema public via pg_type (sans pg_authid
    //    qui requiert superuser). On tente DROP IF EXISTS — silently no-op
    //    si l'user n'est pas owner du type (cas rare).
    const enums = await prisma.$queryRawUnsafe<{ typname: string }[]>(
      `SELECT t.typname
         FROM pg_type t
         JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typtype = 'e' AND n.nspname = 'public'`,
    );
    let droppedEnums = 0;
    for (const { typname } of enums) {
      try {
        await prisma.$executeRawUnsafe(`DROP TYPE IF EXISTS "${typname}" CASCADE`);
        droppedEnums++;
      } catch {
        // Silently skip si pas owner
      }
    }
    if (droppedEnums > 0) {
      console.log(`✓ Dropped ${droppedEnums} enum types`);
    }

    console.log('\nDB nettoyée. Lance maintenant :');
    console.log('  bun run prisma db push');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
