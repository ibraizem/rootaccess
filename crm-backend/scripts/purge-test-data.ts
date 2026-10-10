
import { PrismaClient } from '@prisma/client';

/**
 * SCRIPT DE PURGE DES DONNÉES DE TEST
 * Ce script supprime les données de toutes les tables pour permettre des tests propres,
 * tout en préservant le compte SuperAdmin fondateur (ibrahimizem2@gmail.com).
 */

const prisma = new PrismaClient();

async function purge() {
    console.log('--- DÉBUT DE LA PURGE DES DONNÉES ---');

    // Ordre de suppression pour respecter les contraintes de clés étrangères (du plus dépendant au moins dépendant)
    const tables = [
        'SaasPayment',
        'SaasInvoice',
        'SaasSubscription',
        'WorkspaceDocumentAcceptance',
        'WorkspaceDocument',
        'ChatMessage',
        'ChatRoom',
        'UserAssignment',
        'SubcontractingContract',
        'TeamsWebhookConfig',
        'TaskChecklistItem',
        'TaskEvent',
        'SLARecord',
        'InvoiceLine',
        'Invoice',
        'ResultUnitChecklistItem',
        'ResultUnitEvent',
        'DomainEvent',
        'ResultUnit',
        'Task',
        'Appointment',
        'MeetingSession',
        'FlashMeet',
        'EmailEvent',
        'CampaignLead',
        'EmailTemplate',
        'Campaign',
        'Order',
        'LeadActivity',
        'Lead',
        'Process',
        'ChecklistTemplate',
        'ChecklistItem',
        'Cdo',
        'EventTemplate',
        'AgentAvailability',
        'CalendarEvent',
        'CalendarCredential',
        'ApiKey',
        'PushSubscription',
        'Session',
        'Account',
        'TwoFactor',
        'Notification',
        'View',
        'ProcessBlueprint',
        'NotificationSettings',
        'User',
        'Workspace',
    ];

    for (const table of tables) {
        try {
            const modelName = table.charAt(0).toLowerCase() + table.slice(1);
            const model = (prisma as any)[modelName];
            if (model) {
                const { count } = await model.deleteMany({});
                if (count > 0) console.log(`- ${table} : ${count} entrées supprimées`);
            }
        } catch (e: any) {
            // On ignore les erreurs si la table n'existe pas ou est déjà vide
            if (!e.message.includes('does not exist')) {
                console.warn(`⚠️ Note sur ${table} : ${e.message}`);
            }
        }
    }

    console.log('--- PURGE TOTALE TERMINÉE AVEC SUCCÈS ---');
}

purge()
    .catch((e) => {
        console.error('❌ ERREUR CRITIQUE DURANT LA PURGE :', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
