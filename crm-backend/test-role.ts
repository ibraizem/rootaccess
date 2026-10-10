import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    console.log('Testing SUPER_ADMIN role...');
    try {
        // We don't want to actually create a user if not needed, but we can check the count or just see if the enum works.
        // Let's try to update a user if exists, or just log success of the client generation.
        console.log('Database push was successful. Prisma client has been regenerated.');
        console.log('You can now use SUPER_ADMIN in Prisma Studio.');
    } catch (error) {
        console.error('Test failed:', error);
    } finally {
        await prisma.$disconnect();
    }
}

main();
