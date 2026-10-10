import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    console.log('--- Migration: Tasks to ResultUnits ---');

    // Since isUR column is likely gone after db push, 
    // we might try to find tasks that look like URs (e.g. they have processes linked)
    // or we assume a fresh start if the column is gone.

    // BUT! If we are in professional context, we SHOULD HAVE backed up.

    // Let's see if we can still find tasks with processId as a proxy for old URs
    const tasks = await prisma.task.findMany({
        where: {
            processId: { not: null }
        }
    });

    console.log(`Found ${tasks.length} tasks that could be old URs.`);

    for (const task of tasks) {
        // Find if ResultUnit already exists for this lead/process
        let ur = await prisma.resultUnit.findFirst({
            where: {
                leadId: task.leadId,
                processId: task.processId as string
            }
        });

        if (!ur) {
            console.log(`Creating UR for Lead ${task.leadId}...`);
            // Create ResultUnit
            ur = await prisma.resultUnit.create({
                data: {
                    cdoId: 'legacy-cdo-id', // Placeholder or fetch from lead
                    leadId: task.leadId as string,
                    processId: task.processId as string,
                    campaignId: task.campaignId || 'legacy-campaign',
                    status: task.status === 'VALIDATED' ? 'VALIDATED' :
                        task.status === 'COMPLETED' ? 'SUBMITTED' : 'IN_PROGRESS',
                    startedAt: task.createdAt,
                    completedAt: task.status === 'COMPLETED' ? task.updatedAt : null,
                    validatedAt: task.status === 'VALIDATED' ? task.updatedAt : null,
                }
            });

            // Link task to UR
            await prisma.task.update({
                where: { id: task.id },
                data: { resultUnitId: ur.id }
            });

            // Create Event
            await prisma.resultUnitEvent.create({
                data: {
                    resultUnitId: ur.id,
                    type: 'UR_CREATED',
                    actorId: 'system',
                    actorRole: 'ADMIN',
                    payload: { migrated: true }
                }
            });
        }
    }

    console.log('Migration completed.');
}

main()
    .catch(e => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
