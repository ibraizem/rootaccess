import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
    console.log('🌱 Démarrage du Super-Purge Seed (Nettoyage Absolu)...');

    // 1. Suppression des tables par niveaux de dépendance pour éviter les erreurs FK
    
    console.log('🧹 Purge Niveau 1 (Feuilles et dépendances directes)...');
    await prisma.resultUnitChecklistItem.deleteMany();
    await prisma.resultUnitEvent.deleteMany();
    await prisma.sLARecord.deleteMany();
    await prisma.taskChecklistItem.deleteMany();
    await prisma.taskEvent.deleteMany();
    await prisma.emailEvent.deleteMany();
    await prisma.campaignLead.deleteMany();
    await prisma.invoiceLine.deleteMany();
    await prisma.chatMessage.deleteMany();
    await prisma.domainEvent.deleteMany();
    await prisma.calendarEvent.deleteMany();
    await prisma.workspaceDocumentAcceptance.deleteMany();
    await prisma.userAssignment.deleteMany();

    console.log('🧹 Purge Niveau 2 (Transactions)...');
    await prisma.task.deleteMany();
    await prisma.invoice.deleteMany();
    await prisma.resultUnit.deleteMany();
    await prisma.communication.deleteMany();
    await prisma.appointment.deleteMany();
    await prisma.actionLog.deleteMany();

    console.log('🧹 Purge Niveau 3 (Objets métier principaux)...');
    await prisma.campaign.deleteMany();
    await prisma.order.deleteMany();
    await prisma.leadActivity.deleteMany();
    await prisma.flashMeet.deleteMany();
    await prisma.meetingSession.deleteMany();

    console.log('🧹 Purge Niveau 4 (Configuration et SaaS)...');
    await prisma.checklistItem.deleteMany();
    await prisma.checklistTemplate.deleteMany();
    await prisma.emailTemplate.deleteMany();
    await prisma.notification.deleteMany();
    await prisma.pushSubscription.deleteMany();
    await prisma.saasPayment.deleteMany();
    await prisma.saasInvoice.deleteMany();
    await prisma.saasSubscription.deleteMany();
    await prisma.apiKey.deleteMany();
    await prisma.agentAvailability.deleteMany();
    await prisma.eventTemplate.deleteMany();
    await prisma.chatRoom.deleteMany();
    await prisma.workspaceDocument.deleteMany();
    await prisma.calendarCredential.deleteMany();
    await prisma.view.deleteMany();

    console.log('🧹 Purge Niveau 5 (Structure de base)...');
    await prisma.lead.deleteMany();
    await prisma.process.deleteMany();
    await prisma.cdo.deleteMany();
    await prisma.processBlueprint.deleteMany();
    await prisma.telephonyProvider.deleteMany();
    await prisma.pappersConfig.deleteMany();
    await prisma.outlookConfig.deleteMany();
    await prisma.notificationSettings.deleteMany();
    await prisma.importSettings.deleteMany();
    await prisma.signatureProvider.deleteMany();
    await prisma.verification.deleteMany();
    await prisma.session.deleteMany();
    await prisma.account.deleteMany();
    await prisma.twoFactor.deleteMany();
    await prisma.user.deleteMany();
    await prisma.workspace.deleteMany();

    // Modèles spécifiques s'ils existent (sécurité supplémentaire)
    try { await (prisma as any).teamsWebhookConfig.deleteMany(); } catch (e) {}
    try { await (prisma as any).subcontractingContract.deleteMany(); } catch (e) {}

    console.log('✅ Base de données entièrement vidée !');

    // 2. Création du Workspace Corporate (Unique)
    const workspaceCorporate = await prisma.workspace.create({
        data: {
            id: 'corporate-workspace',
            name: 'DevLink Corporate',
        }
    });

    // 3. Définition du SuperAdmin
    const usersToCreate = [
        {
            email: 'ibrahimizem2@gmail.com',
            name: 'Ibrahim Izem',
            role: UserRole.SUPER_ADMIN,
            password: 'yazido+2017',
            workspaceId: workspaceCorporate.id
        }
    ];

    for (const u of usersToCreate) {
        const hashedPassword = await bcrypt.hash(u.password, 10);
        await prisma.user.create({
            data: {
                email: u.email,
                name: u.name,
                role: u.role,
                image: '',
                workspaceId: u.workspaceId,
                accounts: {
                    create: {
                        providerId: 'credential',
                        accountId: u.email,
                        password: hashedPassword
                    }
                }
            }
        });
    }
    console.log('✅ SuperAdmin et Workspace Corporate créés');

    console.log(`\n📊 Résumé :`);
    console.log(`   - Workspace: ${workspaceCorporate.name}`);
    console.log(`   - Utilisateur créé: ${usersToCreate[0].email} (SUPER_ADMIN)`);
    console.log('\n🚀 Environnement propre et prêt !');
}

main()
    .catch((e) => {
        console.error('❌ Erreur pendant le seed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
