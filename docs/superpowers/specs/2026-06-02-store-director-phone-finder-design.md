# Chasse directeur de magasin + multi-sources numéro (Allax Lead V2)

- **Date** : 2026-06-02
- **Produit** : Allax Lead — pipeline premium V2 (`/v2/leads/*` + worker bulk + sweeper)
- **Objectif** : pour des GMS (moyennes/grandes surfaces), trouver le **directeur de magasin** (nom/prénom) et un **numéro nominatif** via une chaîne multi-sources, sans fournisseur payant.
- **Statut** : design validé, prêt pour plan d'implémentation.

---

## 1. Contexte & problème

Le client veut, par magasin GMS : **nom + prénom du directeur + téléphone (direct si possible) + email pro + adresse**. Constats établis (recherches live) :
- Le « directeur **technique** » n'existe pas par magasin ; le rôle réel et public est **directeur de magasin / d'hypermarché**.
- Les **noms** de directeurs sont trouvables publiquement (LinkedIn, presse pro, org-charts) → captables par le harvester rôle existant.
- Les **téléphones/emails nominatifs exacts** vivent surtout chez des agrégateurs payants (RocketReach…) **derrière paywall**. En open-data, on peut tenter **Pages Blanches/PagesJaunes** via **nom + ville**.

On étend donc le pipeline V2 : cibler le directeur de magasin, croiser **nom + ville → annuaire** pour un numéro, et collecter **tous** les numéros d'établissement, sans BYOK.

## 2. Décisions de design (validées)

| # | Décision | Choix |
|---|----------|-------|
| Cible | Rôle | **Directeur de magasin** (par magasin), pas le siège |
| Numéro | Stratégie | **Tous les numéros d'établissement** + chaîne **nom+ville→annuaire** (Pages Blanches/PagesJaunes/LinkedIn) **avec garde anti-homonyme** (attache si match fort, sinon `non_confirmé`) |
| Sources | Ajouts | `rocketreach.co` (teaser **nom/titre** seulement), `pagesblanches.fr` (tél perso, gardé), `pagesjaunes.fr` (déjà), LinkedIn **via snippets** (jamais de visite linkedin.com) |
| Email | Méthode | Inférence `prénom.nom@enseigne` + vérif (prod) — inchangé (Cluster B/C) |
| RGPD | Posture | Scraping Pages Blanches = données perso → **risque assumé par le user** (responsable de traitement) ; garde anti-homonyme + provenance par numéro |

## 3. Périmètre

**Dans le périmètre :**
- Étendre `leads_role_harvest` pour cibler le directeur de magasin (requête `"directeur" "<enseigne>" "<ville>"`).
- Ajouter `rocketreach.co` + `pagesblanches.fr` au fan-out de sources.
- Étape « phone-finding » : collecte de tous les numéros d'établissement + chaîne nom+ville→annuaire avec garde anti-homonyme.
- Nouveau champ lead `phones: PhoneHit[]` (numéro + source + type + confiance) + `director`.
- Câblage V2 sync (`leads_extract_inner`) + bulk (sweeper). Cache Redis par (nom+ville).
- Surface : `ra-api.ts` types + rendu CRM (liste de numéros avec provenance) + utoipa.

**Hors périmètre :**
- RocketReach **API payante** (BYOK refusé) — on ne scrape que le teaser nom/titre.
- Garantie d'exhaustivité du numéro direct (Pages Blanches = couverture partielle).
- V1.

## 4. Cible & rôle

Requête harvester orientée magasin : pour une enseigne + ville, chercher le **directeur de magasin**. Variantes de rôle testées (ordre) : `directeur de magasin`, `directeur d'hypermarché`, `directeur de supermarché`, `directeur` (fallback large). Le LLM filtre les résultats clairement rattachés à l'enseigne **et** à la ville (anti-bruit).

## 5. Sources ajoutées (fan-out)

- **`rocketreach.co`** — `ScrapedSource` : parse le teaser public → `name` + `title` (+ société). **N'extrait PAS** email/téléphone (gated). Sert à **confirmer le nom** du directeur. Confiance nom 0.7.
- **`pagesblanches.fr`** — source dédiée « annuaire perso » : requête `nom prénom ville` → numéro(s) personnel(s) + ville. Anti-bot fort → ra-pilot (V8/Chromium). Utilisé UNIQUEMENT dans la chaîne nom+ville→numéro (étape 6.3), pas comme source d'entreprise.
- **`pagesjaunes.fr`** (déjà `pjpro`) — numéros pro/établissement.
- **LinkedIn** — via snippets de recherche (harvester existant), jamais de visite `linkedin.com`.

## 6. Pipeline par magasin (étend harvester + cascade)

1. **Maps** : nom magasin, adresse, **ville**, tous les numéros d'établissement → `phones[]` (kind `etablissement`, source `google_maps`, confiance 0.8).
2. **Harvest rôle** : `"<rôle>" "<enseigne>" "<ville>"` → nom du directeur (LLM extrait name+title des snippets) ; confirmation via teaser `rocketreach.co` / snippet LinkedIn.
3. **Chaîne annuaire** (si nom+ville connus) : requête `pagesblanches.fr` / `pagesjaunes.fr` sur `nom prénom ville` → numéro(s) candidat(s).
   - **Garde anti-homonyme** : on attache le numéro avec `kind=direct_annuaire`, `confidence=0.7` **seulement si** le nom normalisé correspond **ET** la ville/département du résultat = celle du magasin. Sinon `kind=direct_annuaire`, `confidence=0.3`, flag `non_confirmé` (gardé mais signalé, jamais présenté comme certain).
4. **Collecte** : `phones: PhoneHit[]` = tous les numéros trouvés (établissement + annuaire), chacun `{ number, source, kind, confidence, confirmed: bool }`. Aucun écrasement : le client voit tout + provenance.
5. **Email** : inférence `prénom.nom@enseigne` + vérif (Cluster B, prod).
6. **Director** : `{ name, email?, phone? }` où `phone` = le numéro le mieux noté (établissement direction > direct_annuaire confirmé > standard).

## 7. DTO

- `PhoneHit { number: String, source: String, kind: String /* etablissement|standard|direct_annuaire */, confidence: f32, confirmed: bool }`.
- Lead : `phones: Vec<PhoneHit>` + `director: { name?, email?, phone? }` (re-utilise les champs décideurs existants quand pertinent).
- Exposé dans `LeadsExtractResponse` / `LeadRowDTO` + `ra-api.ts`.

## 8. Câblage & gating

- **Sync** `leads_extract_inner` (bloc premium) : étape phone-finding après le harvest décideurs (Cluster C).
- **Bulk** : même étape dans le sweeper (la ville vient de `leads.data.city`, déjà propagée).
- **V2 only**. Cache Redis `annuaire:{nom_norm}:{ville}` (TTL ~30j) pour ne pas re-requêter.
- Fan-out borné (cap requêtes/magasin) ; exécution surtout async (bulk) vu la latence Pages Blanches.

## 9. Surface publique

- `ra-api.ts` : `phones?: PhoneHit[]`, `director?`. Rendu CRM (`LeadResultCard`) : liste des numéros avec **badge source + type + confiance** (et « non confirmé » en gris). Le client choisit.
- i18n FR. Pas de fuite tech.

## 10. Tests

- Unitaires purs : garde anti-homonyme (match nom+ville → confirmed=true ; mismatch ville → confirmed=false) ; construction requêtes annuaire ; parsing teaser RocketReach (name/title only, pas de phone) ; dédup numéros.
- Intégration : chaîne mockée (harvest name → annuaire mock → PhoneHit confirmé/non).

## 11. Cohérence & invariants

- 4-sources sync (`phones`/`director` : router + utoipa + handler + `ra-api.ts` + rendu CRM).
- sync == async (phone-finding dans extract ET sweeper).
- Jamais de drop silencieux : numéros non confirmés gardés + flaggués (pas présentés comme sûrs).
- [[linkedin-no-direct-scraping]] : LinkedIn via snippets uniquement, pas de visite linkedin.com.
- Pas de stub : chaîne complète livrée (sources + garde + DTO + rendu).

## 12. Risques & points d'attention

- **RocketReach** : numéro/email gated → scraping = nom/titre seulement. Le numéro direct via RocketReach = API payante (hors périmètre).
- **Pages Blanches** : anti-bot fort (ra-pilot, taux de succès réduit), couverture perso **partielle** (listes rouges/opt-out), latence ↑. **RGPD = responsabilité du user.**
- **Homonyme** : garde nom+ville réduit le risque, ne l'élimine pas → `non_confirmé` plutôt qu'attache en dur.
- **Volume 500** : magasins disponibles en masse (Maps) ; **taux de remplissage du numéro direct partiel** — ne pas promettre 500/500 sur le téléphone direct.
