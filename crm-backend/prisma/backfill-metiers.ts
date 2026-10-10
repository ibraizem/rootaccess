import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/** Découpe "PLOM | CHAU" → ["PLOM","CHAU"], trim, uppercase, sans vides ni "--". */
export function parseActivites(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  return raw
    .split('|')
    .map((s) => s.trim().toUpperCase())
    .filter((s) => s.length > 0 && s !== '--');
}

async function main() {
  // `activite` is a first-class Prisma column (mapped from CSV "activité"),
  // not stored inside customFields.
  const leads = await prisma.lead.findMany({
    select: { id: true, activite: true },
  });
  let updated = 0;
  for (const lead of leads) {
    const metiers = parseActivites(lead.activite);
    if (metiers.length > 0) {
      await prisma.lead.update({ where: { id: lead.id }, data: { metiers } });
      updated++;
    }
  }
  console.log(`Backfill terminé : ${updated}/${leads.length} leads mis à jour.`);
}

main().finally(() => prisma.$disconnect());
