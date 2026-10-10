
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function testCockpit() {
    console.log('🚀 Démarrage du test de l\'API Cockpit...');

    try {
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - 30);

        const [orders, resultUnits, leads, tasks] = await Promise.all([
            prisma.order.findMany(),
            prisma.resultUnit.findMany(),
            prisma.lead.count(),
            prisma.task.count()
        ]);

        console.log(`📊 Données trouvées dans la DB :`);
        console.log(`- Orders: ${orders.length}`);
        console.log(`- Result Units: ${resultUnits.length}`);
        console.log(`- Total Leads: ${leads}`);
        console.log(`- Total Tasks: ${tasks}`);

        // Simulation de la logique getCockpitStats
        const urCommandees = orders.reduce((acc, o) => acc + o.targetUR, 0);
        const urValidees = resultUnits.filter(u => u.status === 'VALIDATED').length;
        const realizedPercent = urCommandees > 0 ? (urValidees / urCommandees) * 100 : 0;

        console.log('\n📈 Indicateurs calculés :');
        console.log(`- UR Commandées: ${urCommandees}`);
        console.log(`- UR Validées: ${urValidees}`);
        console.log(`- % Réalisé global: ${realizedPercent.toFixed(2)}%`);

        if (orders.length > 0) {
            console.log('\n✅ Test structure OK');
        } else {
            console.log('\n⚠️ Attention : Pas d\'orders dans la DB pour un test concluant.');
        }

    } catch (error) {
        console.error('❌ Erreur pendant le test:', error);
    } finally {
        await prisma.$disconnect();
    }
}

testCockpit();
