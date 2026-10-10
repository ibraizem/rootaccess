import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    console.log('--- Suppression de tous les leads ---');

    // Compter les leads avant suppression
    const countBefore = await prisma.lead.count();
    console.log(`Nombre de leads avant suppression: ${countBefore}`);

    if (countBefore === 0) {
        console.log('Aucun lead à supprimer.');
        return;
    }

    // Supprimer tous les leads (les contraintes de clé étrangère feront le reste en cascade)
    const deleteResult = await prisma.lead.deleteMany({});
    console.log(`Nombre de leads supprimés: ${deleteResult.count}`);

    // Vérifier après suppression
    const countAfter = await prisma.lead.count();
    console.log(`Nombre de leads après suppression: ${countAfter}`);

    console.log('Suppression terminée avec succès.');
}

main()
    .catch(e => {
        console.error('Erreur lors de la suppression:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });