import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import { ClsService } from 'nestjs-cls';

@Injectable()
export class PrismaService
  implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  public client: any;

  constructor(private readonly cls: ClsService) {
    const prisma = new PrismaClient({
      log: ['error', 'warn'],
    });

    this.client = (prisma as any).$extends({
      query: {
        $allModels: {
          async $allOperations({ model, operation, args, query }) {
            // Liste exhaustive des modèles à isoler par workspaceId
            const modelsWithWorkspace = [
              'User', 'Cdo', 'Lead', 'Campaign', 'Order', 'Process', 'Communication',
              'TelephonyProvider', 'PappersConfig', 'OutlookConfig', 'SignatureProvider',
              'Invoice', 'InvoiceTemplate', 'MeetingSession', 'SaasSubscription',
              'WorkspaceDocument', 'ChatRoom', 'TeamsWebhookConfig'
            ];

            if (modelsWithWorkspace.includes(model)) {
              const workspaceId = (cls as any).get('workspaceId');

              if (workspaceId) {
                const anyArgs = args as any;
                // Pour les opérations de lecture
                if (['findFirst', 'findMany', 'count', 'aggregate', 'groupBy'].includes(operation)) {
                  anyArgs.where = { ...anyArgs.where, workspaceId };
                }

                // Pour les créations
                if (['create', 'createMany'].includes(operation)) {
                  if (Array.isArray(anyArgs.data)) {
                    anyArgs.data = anyArgs.data.map((item: any) => ({ ...item, workspaceId }));
                  } else {
                    anyArgs.data = { ...anyArgs.data, workspaceId };
                  }
                }

                // Pour les mises à jour et suppressions
                if (['update', 'updateMany', 'upsert', 'delete', 'deleteMany'].includes(operation)) {
                  anyArgs.where = { ...anyArgs.where, workspaceId };
                }
              }
            }

            return query(args);
          },
        },
      },
    });

    // Le Proxy redirige TOUS les appels (modèles, $transaction, etc.) vers le client étendu au runtime
    return new Proxy(this, {
      get: (target, prop) => {
        if (prop in target) {
          return (target as any)[prop];
        }
        return (target.client as any)[prop];
      },
    });
  }

  async onModuleInit() {
    await this.client.$connect();
  }

  async onModuleDestroy() {
    await this.client.$disconnect();
  }
}

/**
 * Trick TypeScript : L'interface fusionnée avec la classe permet au compilateur 
 * de croire que PrismaService possède toutes les propriétés de PrismaClient.
 */
export interface PrismaService extends PrismaClient { }
