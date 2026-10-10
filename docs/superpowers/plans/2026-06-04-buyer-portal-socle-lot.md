# Buyer Portal — Socle + Offre Lot — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Livrer bout-en-bout le socle du portail acheteur (rôle `BUYER`, module `buyer/`) + l'offre **Accès par lot** : recherche catalogue d'artisans filtrée par métier/département/assurance valide, composition d'un lot, paiement Stripe one-shot, export horodaté téléchargeable après paiement.

**Architecture:** On greffe une couche acheteur sur `crm-backend` (NestJS + Prisma + better-auth/JWKS) qui réutilise l'infra coffre-fort existante (`Lead`, `ResultUnitChecklistItem.validUntil/verificationStatus`, `StripeService`). Un nouveau front `buyer-portal` (Vite/React 19) consomme ces endpoints. Le métier artisan, aujourd'hui dans `customFields.activite`, est normalisé en colonne indexée `metiers String[]`.

**Tech Stack:** NestJS 11, Prisma, PostgreSQL, better-auth (JWKS), Stripe (`StripeService` existant), vitest (tests backend), Vite 6 + React 19 (front).

> **CORRECTION MODÈLE (2026-06-04, en cours d'exécution) :** l'acheteur achète des **coordonnées**, pas
> les documents. Les pièces de vérification restent dans le CRM (preuve de litige), jamais exportées.
> En conséquence : **Task 5 (assurance.util) est supprimée**, **Task 6 (catalogue) est simplifiée** (filtres
> `metier`/`department` only, retourne des coordonnées, pas de dépendance à `ResultUnitChecklistItem`), et
> **Task 8 (export) ne contient que des colonnes de coordonnées** (pas de `rcpro_valid_until`/`decennale_valid_until`).
> Les blocs de code ci-dessous antérieurs à cette note reflètent l'ancien modèle — suivre la correction.

**Note repo git :** le répertoire de travail n'est **pas** un dépôt git (`git rev-parse` → false). Les étapes « Commit » sont des **checkpoints** : si `git` n'est pas initialisé, ne pas exécuter `git add/commit`, juste marquer l'étape comme point de vérification. Ne **jamais** lancer `git init` sans demande explicite.

**Note builds :** ne **jamais** lancer `nest build` / `vite build`. Les tests `vitest` (exécution, pas build) sont autorisés. Les migrations Prisma (`prisma migrate dev`) sont autorisées contre la base de dev.

---

## File Structure

**crm-backend (modifié) :**
- `prisma/schema.prisma` — ajout `BUYER` à `UserRole`, champ `Lead.metiers String[]`, modèle `BuyerLot` + enum `BuyerLotPaymentStatus`.
- `prisma/backfill-metiers.ts` — script one-shot : `customFields.activite` → `Lead.metiers[]`.
- `src/buyer/buyer.module.ts` — module, enregistré dans `src/app.module.ts`.
- `src/buyer/assurance.util.ts` — logique pure « assurance valide » (RC Pro + décennale), testée isolément.
- `src/buyer/assurance.util.spec.ts` — test unitaire de la logique pure.
- `src/buyer/buyer-catalog.service.ts` — recherche/filtre artisans.
- `src/buyer/buyer-catalog.service.spec.ts` — test du service catalogue (DB de test).
- `src/buyer/buyer-catalog.controller.ts` — `GET /buyer/catalog`.
- `src/buyer/dto/catalog-query.dto.ts` — DTO de requête catalogue.
- `src/buyer/buyer-lot.service.ts` — composition lot, prix, checkout Stripe, export.
- `src/buyer/buyer-lot.service.spec.ts` — test composition/prix/export.
- `src/buyer/buyer-lot.controller.ts` — `POST /buyer/lots`, `GET /buyer/lots`, `GET /buyer/lots/:id/download`.
- `src/buyer/dto/create-lot.dto.ts` — DTO création lot.
- `src/buyer/buyer-export.service.ts` — génération CSV/XLSX horodaté.
- `src/buyer/buyer-auth.service.ts` — inscription acheteur (`User` rôle `BUYER` + workspace).
- `src/buyer/buyer-auth.controller.ts` — `POST /buyer/signup`.
- `src/buyer/buyer-webhook.controller.ts` — réception confirmation paiement Stripe one-shot pour le lot.

**buyer-portal (nouveau front Vite/React, racine repo) :**
- `buyer-portal/` — app Vite scaffoldée (mirror `crm-frontend`).
- `buyer-portal/src/services/api.ts` — client HTTP (auth JWKS, base URL crm-backend).
- `buyer-portal/src/pages/LoginPage.tsx`, `CatalogPage.tsx`, `ComposeLotPage.tsx`, `MyLotsPage.tsx`.

---

## Task 1: Ajouter le rôle `BUYER`

**Files:**
- Modify: `crm-backend/prisma/schema.prisma` (enum `UserRole`, ~ligne 1398)

- [ ] **Step 1: Ajouter `BUYER` à l'enum `UserRole`**

Dans `crm-backend/prisma/schema.prisma`, l'enum devient :

```prisma
enum UserRole {
  AGENT
  MANAGER
  VALIDATOR
  ADMIN
  SUPER_ADMIN
  PARTNER
  BUYER
}
```

- [ ] **Step 2: Générer la migration**

Run: `cd crm-backend && npx prisma migrate dev --name add_buyer_role`
Expected: migration créée et appliquée, `prisma generate` ré-exécuté automatiquement.

- [ ] **Step 3: Vérifier que le client Prisma connaît `BUYER`**

Run: `cd crm-backend && node -e "const {UserRole}=require('@prisma/client'); console.log(UserRole.BUYER)"`
Expected: affiche `BUYER`.

- [ ] **Step 4: Checkpoint** (commit si repo git : `feat(buyer): add BUYER user role`)

---

## Task 2: Normaliser le métier artisan en colonne indexée

Le métier est aujourd'hui dans `customFields.activite` (chaîne type `"PLOM | CHAU"`, cf. `src/import/import.service.ts`). On le normalise en `Lead.metiers String[]` indexé pour des filtres catalogue rapides et propres.

**Files:**
- Modify: `crm-backend/prisma/schema.prisma` (model `Lead`, ~ligne 172)
- Create: `crm-backend/prisma/backfill-metiers.ts`

- [ ] **Step 1: Ajouter le champ `metiers` au modèle `Lead`**

Dans `model Lead`, après le champ `territoire`, ajouter :

```prisma
  metiers                String[]               @default([])

  @@index([metiers])
```

(L'index GIN sur `String[]` est géré par Postgres ; Prisma émet l'index approprié.)

- [ ] **Step 2: Migration**

Run: `cd crm-backend && npx prisma migrate dev --name add_lead_metiers`
Expected: colonne `metiers` ajoutée, index créé.

- [ ] **Step 3: Écrire le script de backfill**

Create `crm-backend/prisma/backfill-metiers.ts` :

```ts
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/** Découpe "PLOM | CHAU" → ["PLOM","CHAU"], trim, uppercase, sans vides ni "--". */
export function parseActivites(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  return raw
    .split('|')
    .map((s) => s.trim().toUpperCase())
    .filter((s) => s.length > 0 && s !== '--');
}

async function main() {
  const leads = await prisma.lead.findMany({
    select: { id: true, customFields: true },
  });
  let updated = 0;
  for (const lead of leads) {
    const cf = (lead.customFields as Record<string, unknown>) || {};
    const metiers = parseActivites(cf['activite']);
    if (metiers.length > 0) {
      await prisma.lead.update({ where: { id: lead.id }, data: { metiers } });
      updated++;
    }
  }
  console.log(`Backfill terminé : ${updated}/${leads.length} leads mis à jour.`);
}

main().finally(() => prisma.$disconnect());
```

- [ ] **Step 4: Exécuter le backfill**

Run: `cd crm-backend && npx ts-node prisma/backfill-metiers.ts`
Expected: `Backfill terminé : N/M leads mis à jour.` (N > 0).

- [ ] **Step 5: Vérifier**

Run: `cd crm-backend && node -e "const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.lead.count({where:{metiers:{has:'PLOM'}}}).then(c=>{console.log('PLOM:',c);return p.\$disconnect()})"`
Expected: un nombre proche de 3308 (cf. base artisans.csv).

- [ ] **Step 6: Checkpoint** (`feat(buyer): normalize artisan metiers into indexed column`)

---

## Task 3: Modèle `BuyerLot`

**Files:**
- Modify: `crm-backend/prisma/schema.prisma`

- [ ] **Step 1: Ajouter l'enum + le modèle**

À la fin de `schema.prisma` (zone des enums + zone des models) :

```prisma
enum BuyerLotPaymentStatus {
  PENDING
  PAID
  CANCELLED
}

model BuyerLot {
  id                      String                @id @default(cuid())
  workspaceId             String                // workspace de l'acheteur
  label                   String
  criteria                Json                  // filtres utilisés (snapshot)
  artisanIds              String[]              // snapshot des Lead.id vendus
  artisanCount            Int                   @default(0)
  unitPrice               Float                 @default(0)
  priceTotal              Float                 @default(0)
  paymentStatus           BuyerLotPaymentStatus @default(PENDING)
  stripeCheckoutSessionId String?
  exportPath              String?
  createdBy               String?               // User.id acheteur
  createdAt               DateTime              @default(now())
  updatedAt               DateTime              @updatedAt

  @@index([workspaceId])
  @@index([paymentStatus])
}
```

- [ ] **Step 2: Migration**

Run: `cd crm-backend && npx prisma migrate dev --name add_buyer_lot`
Expected: table `BuyerLot` créée.

- [ ] **Step 3: Checkpoint** (`feat(buyer): add BuyerLot model`)

---

## Task 4: Scaffolder le module `buyer/`

**Files:**
- Create: `crm-backend/src/buyer/buyer.module.ts`
- Modify: `crm-backend/src/app.module.ts`

- [ ] **Step 1: Créer le module (vide pour l'instant)**

Create `crm-backend/src/buyer/buyer.module.ts` :

```ts
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [],
  providers: [],
})
export class BuyerModule {}
```

- [ ] **Step 2: Enregistrer dans `app.module.ts`**

Dans `crm-backend/src/app.module.ts`, ajouter l'import en haut :

```ts
import { BuyerModule } from './buyer/buyer.module';
```

et ajouter `BuyerModule,` dans le tableau `imports` (à la suite de `SaasBillingModule,`).

- [ ] **Step 3: Vérifier que l'app démarre (sans build)**

Run: `cd crm-backend && npx vitest run src/buyer 2>&1 | head -5` (aucun test encore → "No test files" attendu, ce qui confirme que le module compile à l'import des prochains tests).
Expected: pas d'erreur de résolution de `BuyerModule`.

- [ ] **Step 4: Checkpoint** (`chore(buyer): scaffold buyer module`)

---

## Task 5: Logique pure « assurance valide » (différenciateur)

Un artisan est « assuré & vérifié » s'il a **à la fois** une RC Pro **et** une décennale dont la pièce est validée (`VALIDATED_API`/`VALIDATED_HUMAN`) et non expirée (`validUntil > now`). La détection se fait **par label** (mêmes termes que `partner.service.ts:167`), pas par code figé.

**Files:**
- Create: `crm-backend/src/buyer/assurance.util.ts`
- Test: `crm-backend/src/buyer/assurance.util.spec.ts`

- [ ] **Step 1: Écrire le test (échoue)**

Create `crm-backend/src/buyer/assurance.util.spec.ts` :

```ts
import { describe, it, expect } from 'vitest';
import { assuranceStatus } from './assurance.util';

const future = new Date(Date.now() + 86400000);
const past = new Date(Date.now() - 86400000);

describe('assuranceStatus', () => {
  it('valide quand RC Pro ET décennale sont validées et non expirées', () => {
    const items = [
      { label: 'Attestation RC PRO', verificationStatus: 'VALIDATED_HUMAN', validUntil: future },
      { label: 'Assurance Décennale', verificationStatus: 'VALIDATED_API', validUntil: future },
    ];
    const r = assuranceStatus(items);
    expect(r.rcproValid).toBe(true);
    expect(r.decennaleValid).toBe(true);
    expect(r.assuranceValide).toBe(true);
  });

  it('invalide si la décennale est expirée', () => {
    const items = [
      { label: 'RC PRO', verificationStatus: 'VALIDATED_HUMAN', validUntil: future },
      { label: 'DÉCENNALE', verificationStatus: 'VALIDATED_HUMAN', validUntil: past },
    ];
    expect(assuranceStatus(items).assuranceValide).toBe(false);
  });

  it('invalide si une pièce est seulement UNVERIFIED', () => {
    const items = [
      { label: 'RC PRO', verificationStatus: 'UNVERIFIED', validUntil: future },
      { label: 'DECENNALE', verificationStatus: 'VALIDATED_HUMAN', validUntil: future },
    ];
    expect(assuranceStatus(items).assuranceValide).toBe(false);
  });

  it('expose les dates d échéance pour l export horodaté', () => {
    const items = [
      { label: 'RC PRO', verificationStatus: 'VALIDATED_HUMAN', validUntil: future },
      { label: 'DECENNALE', verificationStatus: 'VALIDATED_HUMAN', validUntil: future },
    ];
    const r = assuranceStatus(items);
    expect(r.rcproValidUntil?.getTime()).toBe(future.getTime());
    expect(r.decennaleValidUntil?.getTime()).toBe(future.getTime());
  });
});
```

- [ ] **Step 2: Lancer → échec**

Run: `cd crm-backend && npx vitest run src/buyer/assurance.util.spec.ts`
Expected: FAIL (`assuranceStatus` introuvable).

- [ ] **Step 3: Implémenter**

Create `crm-backend/src/buyer/assurance.util.ts` :

```ts
/** Statuts de pièce considérés comme "vérifiés". */
const VALIDATED = new Set(['VALIDATED_API', 'VALIDATED_HUMAN']);

/** Termes de label identifiant une assurance (mêmes que partner.service.ts:167). */
const RCPRO_TERMS = ['RC PRO', 'RCPRO', 'RESPONSABILITE CIVILE'];
const DECENNALE_TERMS = ['DECENNALE', 'DÉCENNALE'];

export interface ChecklistLike {
  label: string | null;
  verificationStatus: string | null;
  validUntil: Date | null;
}

export interface AssuranceResult {
  rcproValid: boolean;
  decennaleValid: boolean;
  assuranceValide: boolean;
  rcproValidUntil: Date | null;
  decennaleValidUntil: Date | null;
}

function matches(label: string | null, terms: string[]): boolean {
  if (!label) return false;
  const up = label.toUpperCase();
  return terms.some((t) => up.includes(t));
}

function isValid(item: ChecklistLike, now: Date): boolean {
  if (!item.verificationStatus || !VALIDATED.has(item.verificationStatus)) return false;
  if (!item.validUntil) return false;
  return item.validUntil.getTime() > now.getTime();
}

export function assuranceStatus(items: ChecklistLike[], now: Date = new Date()): AssuranceResult {
  const rcpro = items.find((i) => matches(i.label, RCPRO_TERMS) && isValid(i, now));
  const decennale = items.find((i) => matches(i.label, DECENNALE_TERMS) && isValid(i, now));
  return {
    rcproValid: !!rcpro,
    decennaleValid: !!decennale,
    assuranceValide: !!rcpro && !!decennale,
    rcproValidUntil: rcpro?.validUntil ?? null,
    decennaleValidUntil: decennale?.validUntil ?? null,
  };
}
```

- [ ] **Step 4: Lancer → succès**

Run: `cd crm-backend && npx vitest run src/buyer/assurance.util.spec.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Checkpoint** (`feat(buyer): add assurance validity logic`)

---

## Task 6: Service catalogue — recherche/filtre artisans

**Files:**
- Create: `crm-backend/src/buyer/dto/catalog-query.dto.ts`
- Create: `crm-backend/src/buyer/buyer-catalog.service.ts`
- Test: `crm-backend/src/buyer/buyer-catalog.service.spec.ts`
- Modify: `crm-backend/src/buyer/buyer.module.ts`

- [ ] **Step 1: DTO de requête**

Create `crm-backend/src/buyer/dto/catalog-query.dto.ts` :

```ts
export class CatalogQueryDto {
  metier?: string;        // ex. "PLOM" (code Activites)
  department?: string;    // ex. "75"
  assuranceValide?: boolean; // true → RC Pro + décennale valides
  page?: number;          // défaut 1
  pageSize?: number;      // défaut 50, max 200
}

export interface CatalogArtisan {
  id: string;
  company: string | null;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  department: string | null;
  metiers: string[];
  assuranceValide: boolean;
  rcproValidUntil: string | null;
  decennaleValidUntil: string | null;
  complianceStatus: string;
}

export interface CatalogResult {
  items: CatalogArtisan[];
  total: number;
  page: number;
  pageSize: number;
}
```

- [ ] **Step 2: Écrire le test (échoue)**

Create `crm-backend/src/buyer/buyer-catalog.service.spec.ts`. Ce test tourne contre la base de dev (lecture seule) :

```ts
import { describe, it, expect, beforeAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { BuyerCatalogService } from './buyer-catalog.service';

const prisma = new PrismaClient();
const service = new BuyerCatalogService(prisma as any);

describe('BuyerCatalogService.search', () => {
  beforeAll(async () => { await prisma.$connect(); });

  it('filtre par métier PLOM', async () => {
    const res = await service.search({ metier: 'PLOM', pageSize: 10 });
    expect(res.total).toBeGreaterThan(0);
    for (const a of res.items) expect(a.metiers).toContain('PLOM');
  });

  it('pagine (pageSize respecté, max 200)', async () => {
    const res = await service.search({ pageSize: 5 });
    expect(res.items.length).toBeLessThanOrEqual(5);
    const big = await service.search({ pageSize: 9999 });
    expect(big.pageSize).toBe(200);
  });

  it('assuranceValide=true ne renvoie que des artisans RC Pro + décennale valides', async () => {
    const res = await service.search({ assuranceValide: true, pageSize: 50 });
    for (const a of res.items) expect(a.assuranceValide).toBe(true);
  });
});
```

- [ ] **Step 3: Lancer → échec**

Run: `cd crm-backend && npx vitest run src/buyer/buyer-catalog.service.spec.ts`
Expected: FAIL (`BuyerCatalogService` introuvable).

- [ ] **Step 4: Implémenter le service**

Create `crm-backend/src/buyer/buyer-catalog.service.ts` :

```ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { assuranceStatus, ChecklistLike } from './assurance.util';
import { CatalogQueryDto, CatalogResult, CatalogArtisan } from './dto/catalog-query.dto';

@Injectable()
export class BuyerCatalogService {
  constructor(private prisma: PrismaService) {}

  async search(q: CatalogQueryDto): Promise<CatalogResult> {
    const page = Math.max(1, q.page ?? 1);
    const pageSize = Math.min(200, Math.max(1, q.pageSize ?? 50));

    const where: any = {};
    if (q.metier) where.metiers = { has: q.metier.toUpperCase() };
    if (q.department) where.department = q.department;

    // On récupère les leads + leurs pièces de checklist pour calculer l'assurance.
    const leads = await this.prisma.lead.findMany({
      where,
      include: {
        resultUnits: { include: { checklistItems: true } },
      },
      orderBy: { score: 'desc' },
    });

    const mapped: CatalogArtisan[] = leads.map((lead) => {
      const items: ChecklistLike[] = lead.resultUnits.flatMap((ru: any) =>
        ru.checklistItems.map((ci: any) => ({
          label: ci.label,
          verificationStatus: ci.verificationStatus,
          validUntil: ci.validUntil,
        })),
      );
      const a = assuranceStatus(items);
      return {
        id: lead.id,
        company: lead.company,
        contactName: lead.contactName,
        email: lead.email,
        phone: lead.phone,
        address: lead.address,
        department: lead.department,
        metiers: lead.metiers,
        assuranceValide: a.assuranceValide,
        rcproValidUntil: a.rcproValidUntil?.toISOString() ?? null,
        decennaleValidUntil: a.decennaleValidUntil?.toISOString() ?? null,
        complianceStatus: lead.complianceStatus,
      };
    });

    const filtered = q.assuranceValide ? mapped.filter((m) => m.assuranceValide) : mapped;
    const total = filtered.length;
    const start = (page - 1) * pageSize;
    const items = filtered.slice(start, start + pageSize);
    return { items, total, page, pageSize };
  }
}
```

- [ ] **Step 5: Enregistrer le provider**

Dans `buyer.module.ts`, ajouter `BuyerCatalogService` à `providers` et `exports`, et importer la classe en haut.

- [ ] **Step 6: Lancer → succès**

Run: `cd crm-backend && npx vitest run src/buyer/buyer-catalog.service.spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 7: Checkpoint** (`feat(buyer): catalog search service`)

---

## Task 7: Controller catalogue — `GET /buyer/catalog`

**Files:**
- Create: `crm-backend/src/buyer/buyer-catalog.controller.ts`
- Modify: `crm-backend/src/buyer/buyer.module.ts`

- [ ] **Step 1: Implémenter le controller**

Create `crm-backend/src/buyer/buyer-catalog.controller.ts` :

```ts
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { BuyerCatalogService } from './buyer-catalog.service';
import { CatalogQueryDto } from './dto/catalog-query.dto';

@Controller('buyer/catalog')
@UseGuards(AuthGuard, RolesGuard)
@Roles('BUYER')
export class BuyerCatalogController {
  constructor(private readonly catalog: BuyerCatalogService) {}

  @Get()
  async search(@Query() q: CatalogQueryDto) {
    return this.catalog.search({
      metier: q.metier,
      department: q.department,
      assuranceValide: String((q as any).assuranceValide) === 'true',
      page: q.page ? Number(q.page) : undefined,
      pageSize: q.pageSize ? Number(q.pageSize) : undefined,
    });
  }
}
```

- [ ] **Step 2: Enregistrer le controller**

Dans `buyer.module.ts`, ajouter `BuyerCatalogController` à `controllers`.

- [ ] **Step 3: Vérifier le câblage (test léger)**

Run: `cd crm-backend && npx vitest run src/buyer/buyer-catalog.service.spec.ts`
Expected: toujours PASS (le service est inchangé ; confirme l'absence de régression d'import du module).

- [ ] **Step 4: Checkpoint** (`feat(buyer): GET /buyer/catalog endpoint`)

---

## Task 8: Service export horodaté (CSV)

**Files:**
- Create: `crm-backend/src/buyer/buyer-export.service.ts`
- Test: `crm-backend/src/buyer/buyer-export.service.spec.ts` (intégré au spec lot ci-dessous si préféré)

- [ ] **Step 1: Écrire le test (échoue)**

Create `crm-backend/src/buyer/buyer-export.service.spec.ts` :

```ts
import { describe, it, expect } from 'vitest';
import { BuyerExportService } from './buyer-export.service';
import { CatalogArtisan } from './dto/catalog-query.dto';

const svc = new BuyerExportService();
const sample: CatalogArtisan[] = [{
  id: '1', company: 'PLOMB EXPRESS', contactName: 'Jean Dupont',
  email: 'j@x.fr', phone: '0600000000', address: '1 rue A, 75001 Paris',
  department: '75', metiers: ['PLOM'], assuranceValide: true,
  rcproValidUntil: '2026-12-31T00:00:00.000Z', decennaleValidUntil: '2026-11-30T00:00:00.000Z',
  complianceStatus: 'ACTIVE',
}];

describe('BuyerExportService.toCsv', () => {
  it('génère un CSV avec entête et coordonnées + dates d échéance assurance', () => {
    const csv = svc.toCsv(sample);
    const [header, row] = csv.trim().split('\n');
    expect(header).toContain('company');
    expect(header).toContain('rcpro_valid_until');
    expect(row).toContain('PLOMB EXPRESS');
    expect(row).toContain('2026-12-31');
  });

  it('échappe les champs contenant une virgule', () => {
    const csv = svc.toCsv(sample);
    expect(csv).toContain('"1 rue A, 75001 Paris"');
  });
});
```

- [ ] **Step 2: Lancer → échec**

Run: `cd crm-backend && npx vitest run src/buyer/buyer-export.service.spec.ts`
Expected: FAIL.

- [ ] **Step 3: Implémenter**

Create `crm-backend/src/buyer/buyer-export.service.ts` :

```ts
import { Injectable } from '@nestjs/common';
import { CatalogArtisan } from './dto/catalog-query.dto';

const COLUMNS: { key: keyof CatalogArtisan; header: string }[] = [
  { key: 'company', header: 'company' },
  { key: 'contactName', header: 'contact_name' },
  { key: 'email', header: 'email' },
  { key: 'phone', header: 'phone' },
  { key: 'address', header: 'address' },
  { key: 'department', header: 'department' },
  { key: 'metiers', header: 'metiers' },
  { key: 'assuranceValide', header: 'assurance_valide' },
  { key: 'rcproValidUntil', header: 'rcpro_valid_until' },
  { key: 'decennaleValidUntil', header: 'decennale_valid_until' },
  { key: 'complianceStatus', header: 'compliance_status' },
];

function esc(v: unknown): string {
  if (v === null || v === undefined) return '';
  const s = Array.isArray(v) ? v.join('|') : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

@Injectable()
export class BuyerExportService {
  toCsv(artisans: CatalogArtisan[]): string {
    const header = COLUMNS.map((c) => c.header).join(',');
    const rows = artisans.map((a) => COLUMNS.map((c) => esc(a[c.key])).join(','));
    return [header, ...rows].join('\n');
  }
}
```

- [ ] **Step 4: Lancer → succès**

Run: `cd crm-backend && npx vitest run src/buyer/buyer-export.service.spec.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Checkpoint** (`feat(buyer): timestamped CSV export service`)

---

## Task 9: Service lot — composition, prix, snapshot

**Files:**
- Create: `crm-backend/src/buyer/dto/create-lot.dto.ts`
- Create: `crm-backend/src/buyer/buyer-lot.service.ts`
- Test: `crm-backend/src/buyer/buyer-lot.service.spec.ts`
- Modify: `crm-backend/src/buyer/buyer.module.ts`

- [ ] **Step 1: DTO**

Create `crm-backend/src/buyer/dto/create-lot.dto.ts` :

```ts
import { CatalogQueryDto } from './catalog-query.dto';

export class CreateLotDto {
  label: string;
  criteria: CatalogQueryDto;   // critères de sélection
  artisanIds?: string[];       // optionnel : sélection explicite (sinon = résultat des critères)
  unitPrice: number;           // prix par artisan, en euros
}
```

- [ ] **Step 2: Test (échoue)** — calcul du prix + snapshot

Create `crm-backend/src/buyer/buyer-lot.service.spec.ts` :

```ts
import { describe, it, expect } from 'vitest';
import { computeLotPricing } from './buyer-lot.service';

describe('computeLotPricing', () => {
  it('priceTotal = unitPrice * nombre d artisans', () => {
    const r = computeLotPricing(['a', 'b', 'c'], 12);
    expect(r.artisanCount).toBe(3);
    expect(r.priceTotal).toBe(36);
  });
  it('lot vide → prix 0', () => {
    expect(computeLotPricing([], 10).priceTotal).toBe(0);
  });
});
```

- [ ] **Step 3: Lancer → échec**

Run: `cd crm-backend && npx vitest run src/buyer/buyer-lot.service.spec.ts`
Expected: FAIL.

- [ ] **Step 4: Implémenter (fonction pure + service)**

Create `crm-backend/src/buyer/buyer-lot.service.ts` :

```ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BuyerCatalogService } from './buyer-catalog.service';
import { CreateLotDto } from './dto/create-lot.dto';

export function computeLotPricing(artisanIds: string[], unitPrice: number) {
  const artisanCount = artisanIds.length;
  return { artisanCount, priceTotal: Math.round(artisanCount * unitPrice * 100) / 100 };
}

@Injectable()
export class BuyerLotService {
  constructor(
    private prisma: PrismaService,
    private catalog: BuyerCatalogService,
  ) {}

  /** Résout les artisanIds (sélection explicite ou résultat des critères, sans pagination). */
  async resolveArtisanIds(dto: CreateLotDto): Promise<string[]> {
    if (dto.artisanIds && dto.artisanIds.length > 0) return dto.artisanIds;
    const res = await this.catalog.search({ ...dto.criteria, page: 1, pageSize: 200 });
    return res.items.map((a) => a.id);
  }

  async createLot(dto: CreateLotDto, workspaceId: string, userId: string) {
    const artisanIds = await this.resolveArtisanIds(dto);
    const { artisanCount, priceTotal } = computeLotPricing(artisanIds, dto.unitPrice);
    return this.prisma.buyerLot.create({
      data: {
        workspaceId,
        label: dto.label,
        criteria: dto.criteria as any,
        artisanIds,
        artisanCount,
        unitPrice: dto.unitPrice,
        priceTotal,
        paymentStatus: 'PENDING',
        createdBy: userId,
      },
    });
  }
}
```

- [ ] **Step 5: Enregistrer le provider**

Dans `buyer.module.ts`, ajouter `BuyerLotService` et `BuyerExportService` à `providers`.

- [ ] **Step 6: Lancer → succès**

Run: `cd crm-backend && npx vitest run src/buyer/buyer-lot.service.spec.ts`
Expected: PASS (2 tests).

- [ ] **Step 7: Checkpoint** (`feat(buyer): lot composition & pricing service`)

---

## Task 10: Paiement Stripe one-shot du lot

Réutilise `StripeService` de `src/saas-billing/stripe.service` (client `new Stripe(...)`, cf. `allax-billing.service.ts`). Mode **`payment`** (one-shot), pas `subscription`.

**Files:**
- Modify: `crm-backend/src/buyer/buyer-lot.service.ts`
- Modify: `crm-backend/src/buyer/buyer.module.ts` (importer le module qui exporte `StripeService`)

- [ ] **Step 1: Confirmer l'export de `StripeService`**

Run: `cd crm-backend && grep -rn "StripeService" src/saas-billing/*.module.ts`
Expected: `StripeService` figure dans `providers` **et** `exports` du module saas-billing. Sinon, l'ajouter aux `exports`.

- [ ] **Step 2: Importer le module Stripe dans `buyer.module.ts`**

Ajouter `SaasBillingModule` (ou le module exportant `StripeService`) aux `imports` de `BuyerModule`.

- [ ] **Step 3: Ajouter la méthode checkout au service**

Dans `buyer-lot.service.ts`, injecter `StripeService` et ajouter :

```ts
// import { StripeService } from '../saas-billing/stripe.service';  // en haut
// constructeur : private stripe: StripeService,

async createCheckout(lotId: string, successUrl: string, cancelUrl: string) {
  const lot = await this.prisma.buyerLot.findUniqueOrThrow({ where: { id: lotId } });
  const session = await this.stripe.client.checkout.sessions.create({
    mode: 'payment',
    line_items: [{
      quantity: 1,
      price_data: {
        currency: 'eur',
        unit_amount: Math.round(lot.priceTotal * 100),
        product_data: { name: `Lot artisans — ${lot.label} (${lot.artisanCount} artisans)` },
      },
    }],
    metadata: { buyerLotId: lot.id },
    success_url: successUrl,
    cancel_url: cancelUrl,
  });
  await this.prisma.buyerLot.update({
    where: { id: lot.id },
    data: { stripeCheckoutSessionId: session.id },
  });
  return { checkoutUrl: session.url, sessionId: session.id };
}
```

> Si `StripeService` n'expose pas un getter `client`, utiliser la propriété réelle du client Stripe de ce service (vérifier `src/saas-billing/stripe.service.ts` et adapter `this.stripe.client` au nom réel, ex. `this.stripe.stripe`).

- [ ] **Step 4: Vérifier la compilation des tests existants**

Run: `cd crm-backend && npx vitest run src/buyer/buyer-lot.service.spec.ts`
Expected: PASS (la fonction pure `computeLotPricing` reste verte ; l'injection Stripe ne casse pas le test qui n'instancie pas le service complet).

- [ ] **Step 5: Checkpoint** (`feat(buyer): stripe one-shot checkout for lot`)

---

## Task 11: Webhook paiement → marquer PAID + générer l'export

Le webhook Stripe existant (`stripe.controller`) reçoit `checkout.session.completed`. On ajoute le traitement du `buyerLotId` présent dans `metadata`.

**Files:**
- Create: `crm-backend/src/buyer/buyer-lot-fulfillment.service.ts`
- Test: `crm-backend/src/buyer/buyer-lot-fulfillment.service.spec.ts`
- Modify: le controller webhook Stripe existant (repérer via `grep -rn "checkout.session.completed" src`)

- [ ] **Step 1: Repérer le handler webhook existant**

Run: `cd crm-backend && grep -rn "checkout.session.completed\|constructEvent\|webhook" src/saas-billing src/allax-billing | head`
Expected: localise le controller qui reçoit les events Stripe (ex. `stripe.controller.ts`).

- [ ] **Step 2: Test du fulfillment (échoue)**

Create `crm-backend/src/buyer/buyer-lot-fulfillment.service.spec.ts` :

```ts
import { describe, it, expect, vi } from 'vitest';
import { BuyerLotFulfillmentService } from './buyer-lot-fulfillment.service';

const lot = { id: 'lot1', artisanIds: ['a'], paymentStatus: 'PENDING' };

function makePrisma() {
  return {
    buyerLot: {
      findUnique: vi.fn().mockResolvedValue(lot),
      update: vi.fn().mockResolvedValue({ ...lot, paymentStatus: 'PAID', exportPath: '/x.csv' }),
    },
  } as any;
}

describe('BuyerLotFulfillmentService.fulfill', () => {
  it('marque le lot PAID et génère un export', async () => {
    const prisma = makePrisma();
    const catalog = { search: vi.fn().mockResolvedValue({ items: [{ id: 'a', company: 'X', metiers: [] }] }) } as any;
    const exporter = { toCsv: vi.fn().mockReturnValue('company\nX') } as any;
    const svc = new BuyerLotFulfillmentService(prisma, catalog, exporter);
    await svc.fulfill('lot1');
    expect(prisma.buyerLot.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ paymentStatus: 'PAID' }) }),
    );
  });
});
```

- [ ] **Step 3: Lancer → échec**

Run: `cd crm-backend && npx vitest run src/buyer/buyer-lot-fulfillment.service.spec.ts`
Expected: FAIL.

- [ ] **Step 4: Implémenter**

Create `crm-backend/src/buyer/buyer-lot-fulfillment.service.ts` :

```ts
import { Injectable } from '@nestjs/common';
import { writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { BuyerCatalogService } from './buyer-catalog.service';
import { BuyerExportService } from './buyer-export.service';

@Injectable()
export class BuyerLotFulfillmentService {
  constructor(
    private prisma: PrismaService,
    private catalog: BuyerCatalogService,
    private exporter: BuyerExportService,
  ) {}

  /** Appelé par le webhook Stripe sur checkout.session.completed (metadata.buyerLotId). */
  async fulfill(buyerLotId: string): Promise<void> {
    const lot = await this.prisma.buyerLot.findUnique({ where: { id: buyerLotId } });
    if (!lot || lot.paymentStatus === 'PAID') return;

    // On régénère les profils complets des artisans figés dans le snapshot.
    const all = await this.catalog.search({ pageSize: 200 });
    const selected = all.items.filter((a) => lot.artisanIds.includes(a.id));
    const csv = this.exporter.toCsv(selected);

    const dir = join(process.cwd(), 'uploads', 'buyer-exports');
    mkdirSync(dir, { recursive: true });
    const exportPath = join('uploads', 'buyer-exports', `lot-${lot.id}.csv`);
    writeFileSync(join(process.cwd(), exportPath), csv, 'utf8');

    await this.prisma.buyerLot.update({
      where: { id: lot.id },
      data: { paymentStatus: 'PAID', exportPath },
    });
  }
}
```

> Note : `catalog.search({pageSize:200})` plafonne à 200 ; un lot ne dépasse pas 200 artisans (cap produit Lot). Si des lots > 200 sont vendus plus tard, paginer ici.

- [ ] **Step 5: Brancher le webhook**

Dans le handler Stripe existant (Step 1), au cas `checkout.session.completed`, ajouter :

```ts
const buyerLotId = event.data.object?.metadata?.buyerLotId;
if (buyerLotId) {
  await this.buyerLotFulfillment.fulfill(buyerLotId);
}
```

(injecter `BuyerLotFulfillmentService` dans ce controller ; exporter le service depuis `BuyerModule` et importer `BuyerModule` là où vit le controller webhook).

- [ ] **Step 6: Enregistrer + exporter le service**

Dans `buyer.module.ts` : ajouter `BuyerLotFulfillmentService` à `providers` et `exports`.

- [ ] **Step 7: Lancer → succès**

Run: `cd crm-backend && npx vitest run src/buyer/buyer-lot-fulfillment.service.spec.ts`
Expected: PASS.

- [ ] **Step 8: Checkpoint** (`feat(buyer): fulfill lot on payment + generate export`)

---

## Task 12: Controller lot — créer / lister / télécharger

**Files:**
- Create: `crm-backend/src/buyer/buyer-lot.controller.ts`
- Modify: `crm-backend/src/buyer/buyer.module.ts`

- [ ] **Step 1: Implémenter le controller**

Create `crm-backend/src/buyer/buyer-lot.controller.ts` :

```ts
import {
  Controller, Get, Post, Body, Param, Query, Req, Res,
  UseGuards, ForbiddenException, NotFoundException, BadRequestException,
} from '@nestjs/common';
import { Response } from 'express';
import { join } from 'path';
import { existsSync, createReadStream } from 'fs';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { BuyerLotService } from './buyer-lot.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLotDto } from './dto/create-lot.dto';

@Controller('buyer/lots')
@UseGuards(AuthGuard, RolesGuard)
@Roles('BUYER')
export class BuyerLotController {
  constructor(
    private readonly lots: BuyerLotService,
    private readonly prisma: PrismaService,
  ) {}

  @Post()
  async create(@Req() req: any, @Body() dto: CreateLotDto, @Query('successUrl') successUrl: string, @Query('cancelUrl') cancelUrl: string) {
    if (!dto.label || dto.unitPrice == null) throw new BadRequestException('label et unitPrice requis');
    const lot = await this.lots.createLot(dto, req.user.workspaceId, req.user.id);
    if (lot.artisanCount === 0) throw new BadRequestException('Aucun artisan ne correspond aux critères');
    const checkout = await this.lots.createCheckout(lot.id, successUrl || '', cancelUrl || '');
    return { lot, checkoutUrl: checkout.checkoutUrl };
  }

  @Get()
  async list(@Req() req: any) {
    return this.prisma.buyerLot.findMany({
      where: { workspaceId: req.user.workspaceId },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Get(':id/download')
  async download(@Req() req: any, @Param('id') id: string, @Res() res: Response) {
    const lot = await this.prisma.buyerLot.findUnique({ where: { id } });
    if (!lot || lot.workspaceId !== req.user.workspaceId) throw new NotFoundException('Lot introuvable');
    if (lot.paymentStatus !== 'PAID' || !lot.exportPath) throw new ForbiddenException('Lot non payé');
    const full = join(process.cwd(), lot.exportPath);
    if (!existsSync(full)) throw new NotFoundException('Export introuvable');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="lot-${lot.id}.csv"`);
    createReadStream(full).pipe(res);
  }
}
```

- [ ] **Step 2: Enregistrer le controller**

Dans `buyer.module.ts`, ajouter `BuyerLotController` à `controllers`.

- [ ] **Step 3: Vérifier non-régression**

Run: `cd crm-backend && npx vitest run src/buyer`
Expected: tous les tests `src/buyer/**` PASS.

- [ ] **Step 4: Checkpoint** (`feat(buyer): lot create/list/download endpoints`)

---

## Task 13: Inscription acheteur (`POST /buyer/signup`)

Crée un `User` rôle `BUYER` + un workspace dédié (réutilise le pattern `invitePartner` de `partner.service.ts:317`). Friction minimale (cf. [[signup-no-plan-choice]]).

**Files:**
- Create: `crm-backend/src/buyer/buyer-auth.service.ts`
- Create: `crm-backend/src/buyer/buyer-auth.controller.ts`
- Modify: `crm-backend/src/buyer/buyer.module.ts`

- [ ] **Step 1: Service d'inscription**

Create `crm-backend/src/buyer/buyer-auth.service.ts` :

```ts
import { Injectable, BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class BuyerAuthService {
  constructor(private prisma: PrismaService) {}

  async signup(data: { email: string; password: string; company: string; name?: string }) {
    const existing = await this.prisma.user.findUnique({ where: { email: data.email } });
    if (existing) throw new BadRequestException('Email déjà utilisé');

    // Workspace dédié à l'acheteur (porte son futur SaasSubscription pour l'abonnement).
    const workspace = await this.prisma.workspace.create({
      data: { name: data.company },
    });

    const hashed = await bcrypt.hash(data.password, 10);
    const user = await this.prisma.user.create({
      data: {
        email: data.email,
        name: data.name || data.company,
        role: 'BUYER',
        workspaceId: workspace.id,
        accounts: {
          create: { providerId: 'credential', accountId: data.email, password: hashed },
        },
      },
    });
    return { userId: user.id, workspaceId: workspace.id };
  }
}
```

> Vérifier le nom réel du modèle workspace : `grep -n "model Workspace\|model SocialOrganization" crm-backend/prisma/schema.prisma` et adapter `this.prisma.workspace` au modèle exact utilisé pour les workspaces CRM.

- [ ] **Step 2: Controller**

Create `crm-backend/src/buyer/buyer-auth.controller.ts` :

```ts
import { Controller, Post, Body, BadRequestException } from '@nestjs/common';
import { BuyerAuthService } from './buyer-auth.service';

@Controller('buyer')
export class BuyerAuthController {
  constructor(private readonly auth: BuyerAuthService) {}

  @Post('signup')
  async signup(@Body() body: { email: string; password: string; company: string; name?: string }) {
    if (!body.email || !body.password || !body.company) {
      throw new BadRequestException('email, password et company requis');
    }
    return this.auth.signup(body);
  }
}
```

- [ ] **Step 3: Enregistrer**

Dans `buyer.module.ts`, ajouter `BuyerAuthService` à `providers` et `BuyerAuthController` à `controllers`.

- [ ] **Step 4: Vérifier**

Run: `cd crm-backend && npx vitest run src/buyer`
Expected: PASS (pas de régression).

- [ ] **Step 5: Checkpoint** (`feat(buyer): buyer signup endpoint`)

---

## Task 14: Scaffolder le front `buyer-portal`

**Files:**
- Create: `buyer-portal/` (app Vite/React, mirror minimal de `crm-frontend`)

- [ ] **Step 1: Scaffolder l'app**

Run: `cd /home/devlink/Bureau/RootAccess-v2 && npm create vite@latest buyer-portal -- --template react-ts`
Expected: dossier `buyer-portal/` créé.

- [ ] **Step 2: Installer les deps**

Run: `cd buyer-portal && npm install`
Expected: install OK.

- [ ] **Step 3: Configurer la base URL API**

Create `buyer-portal/src/services/api.ts` :

```ts
const BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';

async function req(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || res.statusText);
  return res;
}

export const api = {
  signup: (b: { email: string; password: string; company: string }) =>
    req('/buyer/signup', { method: 'POST', body: JSON.stringify(b) }).then((r) => r.json()),
  catalog: (q: Record<string, string>) =>
    req(`/buyer/catalog?${new URLSearchParams(q)}`).then((r) => r.json()),
  createLot: (b: unknown, successUrl: string, cancelUrl: string) =>
    req(`/buyer/lots?successUrl=${encodeURIComponent(successUrl)}&cancelUrl=${encodeURIComponent(cancelUrl)}`,
      { method: 'POST', body: JSON.stringify(b) }).then((r) => r.json()),
  myLots: () => req('/buyer/lots').then((r) => r.json()),
};
```

- [ ] **Step 4: Vérifier le dev server (manuel)**

Run: `cd buyer-portal && npm run dev` (lancer, ouvrir l'URL, Ctrl-C ensuite)
Expected: page Vite par défaut s'affiche sans erreur.

- [ ] **Step 5: Checkpoint** (`chore(buyer-portal): scaffold vite app + api client`)

---

## Task 15: Page catalogue (recherche/filtre)

**Files:**
- Create: `buyer-portal/src/pages/CatalogPage.tsx`

- [ ] **Step 1: Implémenter la page**

Create `buyer-portal/src/pages/CatalogPage.tsx` :

```tsx
import { useState } from 'react';
import { api } from '../services/api';

const METIERS = ['PLOM', 'ELEC', 'SERR', 'CHAU', 'MENU', 'PEIN', 'VITR', 'CLIM'];

export function CatalogPage() {
  const [metier, setMetier] = useState('');
  const [department, setDepartment] = useState('');
  const [assuranceValide, setAssur] = useState(true);
  const [rows, setRows] = useState<any[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  async function search() {
    const q: Record<string, string> = { assuranceValide: String(assuranceValide), pageSize: '200' };
    if (metier) q.metier = metier;
    if (department) q.department = department;
    const res = await api.catalog(q);
    setRows(res.items);
  }

  function toggle(id: string) {
    const next = new Set(selected);
    next.has(id) ? next.delete(id) : next.add(id);
    setSelected(next);
  }

  return (
    <div style={{ padding: 24 }}>
      <h1>Catalogue artisans certifiés</h1>
      <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
        <select value={metier} onChange={(e) => setMetier(e.target.value)}>
          <option value="">Tous métiers</option>
          {METIERS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <input placeholder="Département (ex. 75)" value={department} onChange={(e) => setDepartment(e.target.value)} />
        <label><input type="checkbox" checked={assuranceValide} onChange={(e) => setAssur(e.target.checked)} /> Assurance valide</label>
        <button onClick={search}>Rechercher</button>
      </div>
      <p>{rows.length} artisans — {selected.size} sélectionnés</p>
      <table>
        <thead><tr><th></th><th>Entreprise</th><th>Métiers</th><th>Dépt</th><th>RC Pro</th><th>Décennale</th></tr></thead>
        <tbody>
          {rows.map((a) => (
            <tr key={a.id}>
              <td><input type="checkbox" checked={selected.has(a.id)} onChange={() => toggle(a.id)} /></td>
              <td>{a.company}</td>
              <td>{a.metiers.join(', ')}</td>
              <td>{a.department}</td>
              <td>{a.rcproValidUntil?.slice(0, 10) || '—'}</td>
              <td>{a.decennaleValidUntil?.slice(0, 10) || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

> Le design définitif suit le design system (Fraunces + Geist + JetBrains Mono ; cf. mémoire). Ce squelette est fonctionnel ; l'habillage est traité dans la passe front publique. i18n FR/EN à câbler (cf. [[i18n-fr-en-mandatory]]).

- [ ] **Step 2: Vérification manuelle**

Run: backend (`cd crm-backend && npm run start:dev`) + front (`cd buyer-portal && npm run dev`), se connecter en `BUYER`, rechercher `PLOM` / dépt `75` / assurance valide.
Expected: la table se remplit, les colonnes RC Pro / Décennale affichent des dates.

- [ ] **Step 3: Checkpoint** (`feat(buyer-portal): catalog search page`)

---

## Task 16: Composer un lot + checkout + mes lots

**Files:**
- Create: `buyer-portal/src/pages/ComposeLotPage.tsx`
- Create: `buyer-portal/src/pages/MyLotsPage.tsx`

- [ ] **Step 1: Page de composition (réutilise la sélection du catalogue)**

Create `buyer-portal/src/pages/ComposeLotPage.tsx` :

```tsx
import { useState } from 'react';
import { api } from '../services/api';

export function ComposeLotPage({ artisanIds, criteria }: { artisanIds: string[]; criteria: Record<string, string> }) {
  const [label, setLabel] = useState('');
  const [unitPrice, setUnitPrice] = useState(15);
  const [error, setError] = useState('');

  async function buy() {
    setError('');
    try {
      const success = `${window.location.origin}/lots?paid=1`;
      const cancel = `${window.location.origin}/lots?canceled=1`;
      const res = await api.createLot({ label, criteria, artisanIds, unitPrice }, success, cancel);
      window.location.href = res.checkoutUrl; // redirection Stripe Checkout
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <div style={{ padding: 24 }}>
      <h1>Composer un lot</h1>
      <p>{artisanIds.length} artisans · {(artisanIds.length * unitPrice).toFixed(2)} €</p>
      <input placeholder="Nom du lot (ex. 50 plombiers IDF RCPro 2026)" value={label} onChange={(e) => setLabel(e.target.value)} />
      <input type="number" value={unitPrice} onChange={(e) => setUnitPrice(Number(e.target.value))} /> € / artisan
      <button disabled={!label || artisanIds.length === 0} onClick={buy}>Payer & télécharger</button>
      {error && <p style={{ color: 'red' }}>{error}</p>}
    </div>
  );
}
```

- [ ] **Step 2: Page « mes lots » (téléchargement après paiement)**

Create `buyer-portal/src/pages/MyLotsPage.tsx` :

```tsx
import { useEffect, useState } from 'react';
import { api } from '../services/api';

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export function MyLotsPage() {
  const [lots, setLots] = useState<any[]>([]);
  useEffect(() => { api.myLots().then(setLots); }, []);
  return (
    <div style={{ padding: 24 }}>
      <h1>Mes lots</h1>
      <table>
        <thead><tr><th>Lot</th><th>Artisans</th><th>Total</th><th>Statut</th><th></th></tr></thead>
        <tbody>
          {lots.map((l) => (
            <tr key={l.id}>
              <td>{l.label}</td><td>{l.artisanCount}</td><td>{l.priceTotal} €</td><td>{l.paymentStatus}</td>
              <td>{l.paymentStatus === 'PAID'
                ? <a href={`${BASE}/buyer/lots/${l.id}/download`}>Télécharger</a>
                : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 3: Vérification manuelle bout-en-bout**

Run: parcours complet — recherche → sélection → composer lot → Stripe Checkout (mode test) → retour → webhook marque PAID → « Mes lots » affiche le lien → téléchargement CSV avec coordonnées + dates d'échéance.
Expected: le CSV téléchargé contient les colonnes `company,…,rcpro_valid_until,decennale_valid_until` et uniquement les artisans du lot.

- [ ] **Step 4: Checkpoint** (`feat(buyer-portal): compose lot + checkout + my lots`)

---

## Récapitulatif de couverture (self-review vs spec)

| Spec §                              | Tâche(s)            |
|-------------------------------------|---------------------|
| 3.2 Auth & rôle BUYER               | T1, T13             |
| 3.3 Offre Lot (catalog→lot→export)  | T6, T7, T8, T9, T10, T11, T12, T15, T16 |
| 3.3 Statut assurance horodaté       | T5, T8              |
| 3.6 Modèle `BuyerLot`               | T3                  |
| Normalisation métier (filtre)       | T2                  |
| Front portail acheteur              | T14, T15, T16       |

**Hors périmètre de CE plan (plans dédiés à suivre, pas des stubs) :** Offre Abonnement (gating `SaasSubscription` + statut live), Vérif à la demande (ingestion + checks INSEE/URSSAF + coffre-fort), front public devlink-bpo (positionnement + i18n), branchement API URSSAF réelle.

## Notes de cohérence
- Les statuts de vérif (`VALIDATED_API`, `VALIDATED_HUMAN`, `UNVERIFIED`, `REJECTED`) et la détection assurance par label sont alignés sur `partner.service.ts` existant.
- `BuyerLot.paymentStatus` ∈ `PENDING / PAID / CANCELLED` (enum `BuyerLotPaymentStatus`), utilisé identiquement en T3, T9, T10, T11, T12, T16.
- L'export n'est servi (`GET /buyer/lots/:id/download`) que si `paymentStatus === 'PAID'` (T11 webhook, T12 garde).
- Le client Stripe (`this.stripe.client`) doit être confirmé contre `src/saas-billing/stripe.service.ts` (T10 Step 1/3).
