import { PrismaClient } from '@prisma/client';
const { hashPassword } = require('better-auth/crypto');

const prisma = new PrismaClient();

async function main() {
  const email = 'admin@allax.com';
  const password = 'Allax2026!';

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
      data: { password: hash },
    });
    await prisma.user.update({
      where: { id: existing.id },
      data: { role: 'SUPER_ADMIN', workspaceId: workspace.id },
    });
    console.log('User updated:', email);
  } else {
    console.log('User does not exist, creating via signup not implemented');
  }
  
  await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });
