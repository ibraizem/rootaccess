# Allax Artisans — Landing publique

Date : 2026-06-04
Statut : design validé (oral), en attente review écrite

## 1. Contexte & intention

Allax Artisans est un nouveau produit de la famille Allax (à côté d'Allax Lead / Research) : la
**monétisation du réseau d'artisans certifiés/assurés/vérifiés** (base devlink-bpo/mesdépanneurs,
+8 000 artisans, réseau opéré depuis 2013). Le backend (Buyer Portal — Socle + Lot) est livré ; cette
landing est la **vitrine publique** qui capte les acheteurs B2B et les route vers une demande d'accès.

Acheteurs : franchiseurs énergie (RGE + décennale, CEE), assureurs BTP, groupes immobiliers / syndics,
plateformes (Quotatis, Edilead, Sunleads…).

> **Invariants produit (cf. mémoire) :**
> - On vend des **coordonnées** d'artisans. Les documents de vérification ne se vendent/exportent jamais —
>   ils restent dans le CRM comme **garantie/preuve en cas de litige**. Cf. [[buyer-buys-coordinates-not-docs]].
> - Pas de feature fausse : les 3 offres sont la vision produit, en **vente assistée (devis)**, pas de
>   « buy now » self-serve mensonger. Cf. [[no-fake-features]], [[no-stubs-disguised-as-features]].
> - Pas de fuite tech interne. Cf. [[no-internal-tech-leaks]].
> - i18n FR + EN obligatoire. Cf. [[i18n-fr-en-mandatory]].

## 2. Surface & design language

- **Emplacement** : nouvelle page dans `crm-frontend`, route HashRouter `/product/artisans` (convention
  `/product/*` existante : lead-pro, lead-max, social-media). Ajoutée à la nav Produits.
- **Design system = Allax** (`crm-frontend/src/styles/allax-tokens.css` + `allax-globals.css`) :
  **Plus Jakarta Sans** (famille unique via `--ax-font`), **light B2B premium**, accents
  **émeraude `--ax-lead #00875F`** (primaire — « certifié/assuré/go ») + **magenta `--ax-research`** (touche).
  Cf. [[two-design-systems-allax-vs-rootaccess]]. **Ne pas** importer Fraunces/Geist/JetBrains (= RootAccess).
- **Pas de rupture dark** dans une page light (cf. [[no-dark-section-rupture]]) : différenciation des sections
  par halo / badge / accent, pas par inversion bg/fg. Footer dark autorisé (token `--ax-bg-dark`, déjà la
  convention Allax footer).
- **Composants** dédiés sous `crm-frontend/src/components/artisans/`, un fichier par section
  (responsabilité unique, testables/isolés).
- **i18n** : namespace `artisans` ajouté dans `src/i18n/locales/fr.ts` ET `en.ts` ; aucun texte hardcodé.

## 3. Structure de la page (single-page, scroll ancré)

`pages/ArtisansLanding.tsx` compose, dans l'ordre :

1. **Navbar** — logo Allax, liens d'ancrage (Offres, Pour qui, Contact), switch FR/EN. Réutilise le pattern
   de nav existant si réutilisable, sinon un `ArtisansNavbar` léger.
2. **Hero** (`ArtisansHero.tsx`) — titre « Le réseau d'artisans certifiés, assurés et vérifiés. », sous-titre
   « par zone et par métier, coordonnées activables ». CTA primaire **« Demander un accès »** (scroll vers
   #contact), CTA secondaire **« Voir les offres »** (scroll #offres). Bandeau de confiance : +8 000 artisans,
   ~20 métiers, liste des vérifs (Kbis / CIN+selfie / diplômes / RCPro / décennale / qualifs / label / URSSAF),
   « réseau opéré depuis 2013 ».
3. **Preuve / différenciateur** (`ArtisansProof.tsx`) — « La vérification, c'est notre métier. » Explique le
   contrôle documentaire comme **garantie** : la preuve reste chez Allax, mobilisable en cas de litige ;
   **les documents ne sont jamais cédés**. Ce qu'on fournit = des coordonnées d'artisans garantis vérifiés.
4. **Les 3 offres** (`ArtisansOffers.tsx`, #offres) — 3 cards :
   - **Accès par lot** — sélection one-shot par zone + métier (ex. « 50 plombiers IDF »).
   - **Abonnement** — base vivante segmentée région/métier, statut réseau tenu à jour.
   - **Vérification à la demande** — l'acheteur envoie sa liste → rapport par artisan.
   Tarif affiché = **« Sur devis »** (pas de chiffres inventés). Chaque card → CTA « Demander un accès ».
5. **Pour qui** (`ArtisansSegments.tsx`) — 4 segments (franchiseurs énergie / assureurs BTP / immo-syndics /
   plateformes), une ligne de valeur chacun.
6. **Comment ça marche** (`ArtisansHowItWorks.tsx`) — 3 étapes : définir zone+métier → coordonnées vérifiées
   fournies → activer (lot / abonnement / vérif).
7. **Contact** (`ArtisansContact.tsx`, #contact) — formulaire « Demander un accès » : champs nom, société,
   email, segment (select), message. Soumission = **vrai intake** (voir §4). États : idle / submitting /
   success / error. **Pas de `mailto` fake.**
8. **Footer** (`ArtisansFooter.tsx`) — footer Allax (dark autorisé), liens légaux existants.

## 4. CTA Contact — intake réel

- **Modèle** : nouvelle table Prisma **`ContactRequest`** (`id`, `name`, `company`, `email`, `segment?`,
  `message?`, `source` défaut `'allax-artisans'`, `createdAt`). Découplée de `Lead` — un endpoint public
  sans utilisateur ne peut pas fournir le `workspaceId` requis par `Lead`, et on n'introduit pas de
  workspace par défaut via config (cf. [[no-invented-config-files]]). La demande est persistée, requêtable,
  et convertible en Lead plus tard dans le workspace choisi (hors périmètre).
- **Backend** : endpoint **public** (sans guard) `POST /buyer/contact` dans le module `buyer/`
  (`BuyerContactController` + `BuyerContactService`). Body : `{ name, company, email, segment?, message? }`.
  Crée un `ContactRequest`. Renvoie `{ ok: true }`.
- **Validation** : `email` + `name` + `company` requis → sinon `BadRequestException`.
- **Front** : le formulaire poste via `artisansApi.contact(payload)` (fetch vers le crm-backend),
  affiche succès/erreur.
- Migration via le workflow Prisma désormais réparé (`migrate dev` fonctionne depuis le baseline).

## 5. Découpage des fichiers

**Front (`crm-frontend`)**
- `src/pages/ArtisansLanding.tsx` — compose les sections + gestion scroll-ancre (mirror `Landing.tsx`).
- `src/components/artisans/{ArtisansNavbar,ArtisansHero,ArtisansProof,ArtisansOffers,ArtisansSegments,ArtisansHowItWorks,ArtisansContact,ArtisansFooter}.tsx`
- `src/services/artisans-api.ts` — `contact(payload)`.
- `src/i18n/locales/fr.ts` + `en.ts` — namespace `artisans` (toutes les chaînes).
- `src/App.tsx` — route `/product/artisans`.

**Backend (`crm-backend`)**
- `prisma/schema.prisma` — modèle `ContactRequest` + migration.
- `src/buyer/buyer-contact.service.ts` (+ `.spec.ts`) — crée le `ContactRequest`.
- `src/buyer/buyer-contact.controller.ts` — `POST /buyer/contact` public.
- `src/buyer/dto/contact.dto.ts`.
- `src/buyer/buyer.module.ts` — enregistre les deux.

## 6. Hors périmètre

- Tarifs chiffrés (restent « Sur devis » jusqu'à arbitrage commercial).
- Pages additionnelles (offres détaillées, à propos) — landing seule validée.
- Self-serve checkout depuis la landing (le checkout Lot vit dans le buyer-portal, pas ici).

## 7. Critères d'acceptation

- Route `/product/artisans` rend la landing complète, FR et EN, sans texte hardcodé.
- Tokens Allax uniquement (aucun Fraunces/Geist/JetBrains, aucune section dark isolée hors footer).
- Les 3 offres affichées « Sur devis », CTA → formulaire de contact.
- `POST /buyer/contact` crée un Lead `source: 'allax-artisans'` ; le formulaire affiche succès/erreur.
- Aucune mention de document vendu/exporté ; vérification présentée comme garantie.
