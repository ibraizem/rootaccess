# Buyer Portal — Monétisation du réseau d'artisans certifiés

Date : 2026-06-04
Statut : design validé (oral), en attente review écrite

## 1. Contexte & intention

DevLink/mesdépanneurs dispose d'une base de **~7 700 artisans** (dépannage à domicile + rénovation, France),
dont ~400 recrutés et certifiés via le coffre-fort numérique (août 2025 → avril 2026), avec opt-in signé.

L'infrastructure de **preuve** (supply) est **déjà en production** dans `crm-backend` :

- `Lead` = artisan ; `ResultUnitChecklistItem` = chaque pièce justificative (RCPro, décennale, KBIS,
  CIN, qualifs, URSSAF) avec `verificationStatus` (`UNVERIFIED / VALIDATED_API / VALIDATED_HUMAN / REJECTED`),
  `validatedByUser`, et **`validUntil`** (date d'échéance).
- `complianceStatus` global par artisan : `ACTIVE / PENDING / BLOCKED`.
- `ComplianceSchedulerService` (cron 03:00) : scanne `validUntil`, relances **J-30 / J-15 / J-1**.
- `PartnerPage` : portail où l'artisan dépose ses pièces, fait un selfie d'identité, saisit son code
  URSSAF, e-signe.
- Billing : `SaasSubscription` (workspace-scoped, Stripe câblé via `allax-billing`), `SaasInvoice`,
  `SaasPaymentMethod`.
- Auth : JWKS (better-auth NestJS source unique), `RolesGuard` + `@Roles`, `UserRole` enum.

**Ce qui manque = la couche acheteur (demande).** Objet de ce spec : un **portail acheteur, app dédiée**,
qui monétise cette base via 3 offres. Le consentement de revente est **acquis** (opt-in signé) — non traité ici.

Acheteurs cibles : franchiseurs énergie (installateurs RGE + décennale pour CEE), assureurs BTP,
groupes immobiliers, syndics de copropriété, plateformes concurrentes (Quotatis, Edilead, Sunleads…).

> **CORRECTION MODÈLE (2026-06-04) — ce qui se vend :** l'acheteur achète les **coordonnées** des
> artisans (nom, mobile, email, adresse, métier, zone). Les **documents de vérification** (RCPro,
> décennale, KBIS, CIN, selfie, diplômes, URSSAF) **ne se vendent jamais, ne s'exportent jamais et ne
> s'intègrent nulle part dans le portail acheteur** : ils restent dans le CRM (coffre-fort) et servent de
> **preuve en cas de litige**. La vérification est une **garantie du vendeur** sur sa base, pas un statut
> par-document interrogeable par l'acheteur. → Pas de filtre ni d'export basé sur `ResultUnitChecklistItem`.

## 2. Les 3 offres

1. **Accès par lot (one-shot)** — l'acheteur compose un lot filtré (ex. « 50 plombiers IDF, RCPro valide
   2026 »), paie, télécharge un export horodaté (CSV/XLSX) avec coordonnées complètes.
2. **Abonnement mensuel** — accès récurrent à la base filtrée + **statut assurance live** (exposition
   directe de `validUntil` / `complianceStatus`, déjà tenus à jour par `ComplianceSchedulerService`).
   Gating via `SaasSubscription`.
3. **Vérif à la demande (€/artisan)** — l'acheteur upload SA liste → on réutilise le flux coffre-fort
   (invitation `PartnerPage` + checks SIREN/URSSAF automatiques) → rapport PDF par artisan, facturé au volume.

## 3. Architecture

### 3.1 Vue d'ensemble

```
buyer-portal (Vite/React, app dédiée)          devlink-bpo (site public — positionnement + 3 offres)
        │  JWKS (rôle BUYER)                            │  CTA → buyer-portal
        ▼                                               ▼
crm-backend (NestJS) ── module `buyer/` ──┬── catalog.service   (recherche/filtre artisans)
                                          ├── lots.service       (compose lot, export, facture)
                                          ├── subscription gating (SaasSubscription)
                                          └── verification-request.service (vérif à la demande)
        │
        ├── réutilise : Lead, ResultUnitChecklistItem (validUntil, verificationStatus, complianceStatus)
        ├── réutilise : ComplianceSchedulerService (fraîcheur statut assurance)
        ├── réutilise : PartnerPage + invitePartner (vérif à la demande)
        ├── réutilise : compliance-pdf.service (rapports)
        └── réutilise : SaasSubscription / SaasInvoice / Stripe (allax-billing)
```

### 3.2 Auth & rôle BUYER

- Étendre `UserRole` enum : ajouter `BUYER`.
- `buyer-portal` s'authentifie via JWKS comme les autres surfaces. `RolesGuard` protège `/buyer/*` par `@Roles('BUYER')`.
- Un acheteur = un `User` rôle `BUYER` rattaché à un `workspace` acheteur (réutilise le modèle workspace
  pour porter son `SaasSubscription` et ses factures, comme les workspaces Allax).
- Inscription acheteur : friction minimale (cf. [[signup-no-plan-choice]] — choix de plan post-inscription).

### 3.3 Offre Lot — `POST /buyer/lots`

- `GET /buyer/catalog?metier=PLOM&department=75&page=…`
  - Filtres : `metier` (codes `metiers` réels : PLOM, ELEC, SERR, CHAU, MENU, PEIN, REDF, VITR, REVS,
    CLIM…), `department`, `actif`. **Pas de filtre `assuranceValide`** (la vérification n'est pas un statut
    par-document vendu — cf. correction modèle).
  - Renvoie les **coordonnées** (company, contactName, email, phone, address, department, metiers).
- Compose un lot (sélection ou critères + quota), prix calculé au volume, `POST /buyer/lots` →
  - crée `BuyerLot` (snapshot des artisans + critères + horodatage + `priceTotal` + `paymentStatus`),
  - paiement via **Stripe Checkout one-shot** (`mode: 'payment'`, réutilise `StripeService` de `saas-billing`).
    `SaasInvoice` est lié à un `subscriptionId` obligatoire (conçu pour l'abonnement) → **non utilisé pour le Lot**.
  - après paiement confirmé (webhook), génère le fichier export (CSV/XLSX) stocké, lien de téléchargement signé.
  - **L'export n'est téléchargeable qu'une fois `paymentStatus = PAID`.**
  - **Contenu de l'export = coordonnées uniquement** : company, contactName, email, phone, address,
    department, metiers. **Aucune colonne document/assurance/`validUntil`.** La mention « réseau vérifié »
    relève de la garantie commerciale du vendeur, pas d'une donnée document exportée.
- L'export horodate la date de vérification de chaque pièce (« RCPro vérifiée le … valide jusqu'au … »)
  — c'est l'argument différenciant face à une liste brute.

### 3.4 Offre Abonnement — gating `SaasSubscription`

- Plans abonnement (segmentés région/métier ou full base) portés par `SaasSubscription` du workspace acheteur.
- `GET /buyer/catalog` et un `GET /buyer/artisans/:id` accessibles tant que l'abonnement est `ACTIVE`.
- **Statut assurance live** : le champ exposé est `validUntil` + `complianceStatus`, déjà maintenus par
  `ComplianceSchedulerService`. Pas de polling assureur (pas d'API publique RCPro/décennale) — la fraîcheur
  vient du suivi d'échéance + relance artisan déjà en place.
- Webhook/flux : un artisan dont la RCPro expire bascule `complianceStatus` → l'abonné le voit changer de statut.

### 3.5 Offre Vérif à la demande — `verification-request`

- `POST /buyer/verifications` : l'acheteur upload une liste (CSV : raison sociale, SIREN, email/mobile artisan).
- Pour chaque artisan :
  - **Checks automatiques** : existence/activité SIREN (moteur INSEE déjà indexé), forme juridique, URSSAF
    (API à brancher — aujourd'hui mock dans `partner.service.ts`).
  - **Pièces assurance** : on `invitePartner` (flux `PartnerPage` existant) pour qu'il dépose RCPro/décennale ;
    validation auto (OCR) + humaine (`VALIDATED_HUMAN`).
- Statut de la demande suivi (PENDING → IN_PROGRESS → COMPLETE), un rapport PDF par artisan via
  `compliance-pdf.service`, facturé au volume (`SaasInvoice`).
- Niveau « instantané » (SIREN/URSSAF only) vs « assurance certifiée » (avec dépôt de pièces) géré par un
  champ `depth` sur la demande.

### 3.6 Modèle de données (nouvelles tables Prisma)

- `BuyerLot` : id, workspaceId (acheteur), criteria (Json), artisanIds (snapshot), unitPrice, priceTotal,
  paymentStatus (`PENDING / PAID / CANCELLED`), stripeCheckoutSessionId, exportPath, createdAt.
- `BuyerVerificationRequest` : id, workspaceId, depth (`INSTANT` | `CERTIFIED`), status, invoiceId, createdAt.
- `BuyerVerificationItem` : id, requestId, raisonSociale, siren, email, leadId?(si entré au coffre-fort),
  sirenStatus, urssafStatus, rcproStatus, decennalStatus, reportPath, status.
- Réutilise `SaasSubscription` pour l'abonnement (pas de nouvelle table billing).

### 3.7 Front public devlink-bpo

- Positionnement : « réseau d'artisans **certifiés, assurés, vérifiés**, disponibles par zone et par métier »
  (pas « base de données »).
- 3 offres présentées + preuve (le coffre-fort comme différenciateur : chaque pièce vérifiée + échéance suivie).
- CTA → inscription / contact commercial vers le `buyer-portal`.
- i18n FR/EN (cf. [[i18n-fr-en-mandatory]]).

## 4. Découpage & ordre d'implémentation

Le **Lot** est le chemin le plus court vers du cash → livré en premier, mais **bout-en-bout**
(cf. [[no-stubs-disguised-as-features]], [[no-deferred-work]]) :

1. **Socle** : rôle `BUYER` + auth JWKS + module `buyer/` + tables Prisma + migration.
2. **Offre Lot** : catalog search + compose lot + export + facture Stripe one-shot + pages buyer-portal.
3. **Offre Abonnement** : gating `SaasSubscription` + exposition statut assurance live + pages.
4. **Offre Vérif à la demande** : ingestion liste + checks auto (INSEE/SIREN, URSSAF) + invitation coffre-fort
   + rapport PDF + facture volume + pages.
5. **Front public devlink-bpo** : positionnement + 3 offres + i18n.

Chaque étape inclut son front, ses endpoints, ses tests — pas de sous-route en stub.

## 5. Hors périmètre / dépendances connues

- **API URSSAF réelle** : aujourd'hui mockée (`partner.service.ts`). À brancher (OAuth2 client credentials,
  `developer.urssaf.fr`) pour crédibiliser checks URSSAF — dépendance, pas bloquant pour le Lot.
- Pas de polling live des assureurs (aucune API publique RCPro/décennale) — fraîcheur = suivi `validUntil`.
- Le consentement revente est acquis (opt-in signé) — pas de mécanique de consentement à construire.

## 6. Invariants à respecter (cf. CLAUDE.md / mémoire)

- 4 sources sync par endpoint (router + utoipa/doc + handler + client front) — adapté NestJS (controller +
  DTO + service + client front).
- `validate_url_not_internal` / crédits atomiques si applicable côté RA — non concerné ici (NestJS/Prisma).
- i18n FR+EN obligatoire sur tout composant public.
- Pas de nouveau fichier de config infra (cf. [[no-invented-config-files]]).
