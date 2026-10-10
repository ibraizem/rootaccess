import { PrismaClient } from '@prisma/client';
import { hashPassword } from 'better-auth/crypto';

const prisma = new PrismaClient();

async function main() {
  const email = 'admin@allax.com';
  const password = 'Allax2026!';
  const name = 'Super Admin';

  let workspace = await prisma.workspace.findFirst();
  if (!workspace) {
    workspace = await prisma.workspace.create({
      data: { name: 'Allax Demo', language: 'fr', timezone: 'Europe/Paris' },
    });
    console.log('Workspace created:', workspace.id);
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    const hash = await hashPassword(password);
    await prisma.account.updateMany({
      where: { userId: existing.id, providerId: 'credential' },
      data: { password: hash, passwordUpdatedAt: new Date() },
    });
    await prisma.user.update({
      where: { id: existing.id },
      data: { role: 'SUPER_ADMIN', workspaceId: workspace.id },
    });
    console.log('User updated - login with admin@allax.com / Allax2026!');
  } else {
    // Create user directly (better-auth compatible)
    const hash = await hashPassword(password);
    const user = await prisma.user.create({
      data: {
        email,
        name,
        emailVerified: true,
        role: 'SUPER_ADMIN',
        workspaceId: workspace.id,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    await prisma.account.create({
      data: {
        userId: user.id,
        accountId: user.id,
        providerId: 'credential',
        password: hash,
        passwordUpdatedAt: new Date(),
      },
    });
    console.log('User created - login with admin@allax.com / Allax2026!');
  }
  
  await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });
