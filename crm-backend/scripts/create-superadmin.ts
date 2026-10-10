// Script de création d'un superadmin Allax CRM.
//
// Utilise directement Prisma + better-auth password hash pour créer :
//   - 1 Workspace par défaut (si pas existant)
//   - 1 User SUPER_ADMIN attaché au workspace
//   - 1 Account better-auth (provider 'credential') avec password hashé
//
// Usage :
//   cd crm-backend
//   bun run scripts/create-superadmin.ts
//
// Si l'user existe déjà, le password est mis à jour. Idempotent.

import { PrismaClient } from '@prisma/client';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { hashPassword } from 'better-auth/crypto';
import * as readline from 'readline/promises';
import { stdin, stdout } from 'process';

const prisma = new PrismaClient();

async function prompt(question: string, defaultValue?: string): Promise<string> {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  const ans = await rl.question(`${question}${defaultValue ? ` [${defaultValue}]` : ''} : `);
  rl.close();
  return ans.trim() || defaultValue || '';
}

async function main() {
  console.log('═══════════════════════════════════════════');
  console.log('  Création superadmin Allax CRM');
  console.log('═══════════════════════════════════════════\n');

  const email = await prompt('Email', 'admin@allax.com');
  const password = await prompt('Password', 'Allax2026!');
  const name = await prompt('Nom complet', 'Super Admin');
  const workspaceName = await prompt('Nom du workspace', 'Allax Demo');

  // 1. Workspace : crée si absent (1 seul workspace par défaut au démarrage)
  let workspace = await prisma.workspace.findFirst();
  if (!workspace) {
    workspace = await prisma.workspace.create({
      data: { name: workspaceName, language: 'fr', timezone: 'Europe/Paris' },
    });
    console.log(`✓ Workspace créé : ${workspace.name} (${workspace.id})`);
  } else {
    console.log(`✓ Workspace existant : ${workspace.name} (${workspace.id})`);
  }

  // 2. better-auth instance (minimal pour avoir signUpEmail + hashPassword)
  const auth = betterAuth({
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    emailAndPassword: { enabled: true },
    user: {
      additionalFields: {
        workspaceId: { type: 'string', required: true },
        role: { type: 'string', required: false, defaultValue: 'USER' },
      },
    },
  });

  // 3. Crée ou update l'user via better-auth signUp
  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      console.log(`✓ User existant : ${email} — update password...`);
      // Hash via l'API officielle better-auth (scrypt par défaut, compat
      // avec le verify côté signIn).
      const hash = await hashPassword(password);
      // Upsert pour gérer le cas où l'Account credential n'existe pas (user
      // créé via OAuth ou via signUp incomplet).
      const accountId = `${existing.id}-credential`;
      const exAccount = await prisma.account.findFirst({
        where: { userId: existing.id, providerId: 'credential' },
      });
      if (exAccount) {
        await prisma.account.update({
          where: { id: exAccount.id },
          data: { password: hash, passwordUpdatedAt: new Date() },
        });
      } else {
        await prisma.account.create({
          data: {
            userId: existing.id,
            accountId: existing.id,
            providerId: 'credential',
            password: hash,
            passwordUpdatedAt: new Date(),
          },
        });
      }
      // Garantit role SUPER_ADMIN + workspaceId
      await prisma.user.update({
        where: { id: existing.id },
        data: { role: 'SUPER_ADMIN' as any, workspaceId: workspace.id },
      });
      console.log(`✓ Password mis à jour + role SUPER_ADMIN appliqué`);
    } else {
      const result = await (auth as any).api.signUpEmail({
        body: {
          email,
          password,
          name,
          workspaceId: workspace.id,
          role: 'SUPER_ADMIN',
        },
      });
      console.log(`✓ User créé : ${email} (${result.user?.id})`);
      // Force le role SUPER_ADMIN (better-auth peut écraser au défaut)
      await prisma.user.update({
        where: { email },
        data: { role: 'SUPER_ADMIN' as any },
      });
    }
  } catch (e: any) {
    console.error(`Erreur création user : ${e.message}`);
    throw e;
  }

  console.log('\n═══════════════════════════════════════════');
  console.log('  Compte prêt — login via :');
  console.log(`  http://localhost:3002/#/signin`);
  console.log(`  email   : ${email}`);
  console.log(`  password: ${password}`);
  console.log('═══════════════════════════════════════════');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
