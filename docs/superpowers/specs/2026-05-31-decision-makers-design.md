# Cluster C — Décideurs nommés garantis (Allax Lead V2)

- **Date** : 2026-05-31
- **Produit** : Allax Lead — pipeline premium `/v2/leads/*` (plan Max)
- **Périmètre** : Cluster C de la roadmap d'enrichissement. S'appuie sur Cluster A (enrichissement INSEE) et Cluster B (vérification email), déjà livrés.
- **Statut** : design validé, prêt pour plan d'implémentation.

---

## 1. Contexte & problème

Le pipeline V2 extrait déjà des `key_decision_makers` (`scoring::LeadScore`) : le LLM lit les
pages équipe/à-propos et produit `{ name, role, linkedin_url: null, email_guess: null }`. Le bloc
premium de `leads_extract_inner` fusionne ces décideurs dans `contacts` (par nom), et
`leads_dorking::dork_decision_makers` complète l'URL LinkedIn via `site:linkedin.com/in/` (avec
anti-homonyme par slug). L'`email_guess` est une **supposition LLM non vérifiée**.

C'est du best-effort, pas une garantie : l'email est souvent faux, et rien ne croise avec le
dirigeant officiel. Or les Clusters A et B changent la donne :
- **A** fournit le **dirigeant officiel INSEE** (autoritaire pour EI/TPE).
- **B** fournit la **vérification de délivrabilité** d'un email.

Cluster C transforme le best-effort en **décideur nommé contactable** : nom + rôle + **email
nominatif vérifié** (inféré et prouvé), en fusionnant LLM + dirigeant INSEE, sans jamais scraper
LinkedIn.

## 2. Décisions de design (validées)

| # | Décision | Choix retenu |
|---|----------|--------------|
| Email décideur | Stratégie | **Inférence de pattern + génération + vérification SMTP** (Cluster B). Pas de simple "vérifier le guess LLM" |
| Sources | Décideurs | **LLM pages + dirigeant INSEE** (Cluster A), dédup par nom normalisé (INSEE prime) |
| Gating | Où | **V2 premium uniquement** |
| LinkedIn | Acquisition | URL via dorking existant uniquement — **jamais de scraping linkedin.com** ([[linkedin-no-direct-scraping]]) |
| Facturation | Impact | **Inchangée** (règle du Cluster B : pas de facturation d'un contact email-invalide-sans-tél) |

## 3. Périmètre

**Dans le périmètre :**
- Module `leads_decision_makers` : résolution unifiée (LLM + INSEE), inférence de pattern email,
  génération de candidats, vérification via Cluster B, dédup, annotation.
- Champ `LeadContact.is_decision_maker: bool`.
- Câblage V2 sync (`leads_extract_inner`) + async (`sweeper`).
- Surface publique : utoipa, frontend (badge "Décideur"), i18n FR/EN, page produit.
- Tests unitaires + intégration (vérificateur mocké).

**Hors périmètre :**
- Scraping de profils LinkedIn (interdit). Le dorking d'URL existant est conservé tel quel.
- Enrichissement de décideurs via partenaire data tiers (autre sujet).
- Signaux d'intention / timing (Cluster D).

## 4. Résolution des décideurs (sources unifiées)

Construire une liste de travail `DecisionMaker { name, role, source }` :
- **LLM pages** (existant) : `score.key_decision_makers` → `source = "page"`.
- **Dirigeant INSEE** (Cluster A) : si l'enrichissement a produit un champ `dirigeant`, l'ajouter
  avec `role = "Dirigeant"`, `source = "insee"`. Nom **autoritaire**.

Dédup par **nom normalisé** (minuscules + sans accents + espaces compactés). En cas de collision,
le rôle/nom INSEE prime (autoritaire) ; on conserve l'union des signaux (linkedin, email).

## 5. Email nominatif : inférence + génération + vérification

### 5.1 Domaine email
Le domaine cible est celui des emails déjà extraits sur le site (prendre le domaine majoritaire) ;
à défaut, le domaine registrable du prospect.

### 5.2 Inférence de pattern
Si on connaît un couple (nom, email) sur le site (un contact ayant à la fois `name` et `email`),
on en **déduit le pattern** en comparant le local-part au prénom/nom normalisés :
- `jean.martin` → `{prenom}.{nom}`
- `jmartin` → `{p}{nom}`
- `jean` → `{prenom}`
- `martin` → `{nom}`
- `jeanmartin` → `{prenom}{nom}`

Pattern inféré → priorité 1. Sinon, liste ordonnée par fréquence FR/EN :
`{prenom}.{nom}`, `{p}{nom}`, `{prenom}`, `{nom}`, `{prenom}{nom}`.

### 5.3 Génération de candidats
Pour un décideur sans email déjà `deliverable` :
- Normaliser le nom : minuscules, **sans accents** (é→e, ç→c…), split sur espaces → `prenom` =
  premier token, `nom` = dernier token (particules `de`/`le`/`la`/`du` ignorées en tête de nom).
- Appliquer chaque pattern (inféré d'abord, puis la liste) → adresses `local@domaine`.
- **Cap dur : 4 candidats** par décideur.

### 5.4 Vérification
Passer chaque candidat à `verify_email_cached` (Cluster B), **s'arrêter au 1er `deliverable`**.
- Domaine **catch-all** : tous les candidats "passent" → on ne peut distinguer → garder le candidat
  du **pattern le plus probable** (inféré si dispo, sinon `{prenom}.{nom}`) avec statut **`risky`**.
- Aucun candidat deliverable et pas catch-all → pas d'email attribué (le décideur reste avec nom +
  rôle + éventuelle URL LinkedIn).

Cap + arrêt au 1er succès + cache du Cluster B → **protègent la réputation IP** et bornent la latence.

## 6. Annotation & garantie

- Fusion dans `contacts` (dédup par nom normalisé), comme aujourd'hui mais robustifié.
- **Nouveau champ** `LeadContact.is_decision_maker: bool` (true pour les contacts issus de la
  résolution décideurs).
- L'email attribué hérite des champs de statut du Cluster B (`email_status`, `email_confidence`,
  `email_is_role`) — la vérification a déjà eu lieu pendant la génération.
- **Décideur "garanti"** = nom + rôle + (email `deliverable`/`risky` **OU** URL LinkedIn). Les
  décideurs sans aucun canal restent présents (transparence) mais sans la qualité "contactable".
- Dorking LinkedIn (existant) conservé pour compléter l'URL.
- **Facturation inchangée** (Cluster B).

## 7. Câblage V2 (sync + async, parité)

Nouveau module `crates/neuro-api/src/handlers/leads_decision_makers.rs` exposant une fonction
`resolve_and_enrich(state, &mut contacts, llm_dms, insee_dirigeant, email_domain)` qui : unifie les
sources, infère le pattern, génère + vérifie les emails, annote `contacts`.

- **Sync** : dans `leads_extract_inner` (bloc premium), remplace/étend le merge actuel de
  `key_decision_makers`. L'ordre reste : enrichissement A → décideurs C → vérif emails B (les
  emails de décideurs sont vérifiés *pendant* leur génération, donc avant le comptage facturable).
- **Async** : même résolution dans `leads_export_sweeper` (invariant sync == async).

Respecte [[linkedin-no-direct-scraping]] : URL LinkedIn via dorking uniquement.

## 8. Surface publique

- **utoipa** : MAJ schéma `LeadContact` (`is_decision_maker`). 4-sources sync.
- **Frontend** `LeadResultBody.tsx` : badge "Décideur" sur les contacts concernés (en plus du badge
  statut email du Cluster B). Type TS étendu.
- **i18n FR + EN** : libellé du badge. Aucun texte hardcodé ([[i18n-fr-en-mandatory]]).
- **Page produit** : argument "le bon interlocuteur, avec son email vérifié" — ton directeurs
  commerciaux ([[allax-audience-ceo-sales-director]]), sans fuite tech ([[no-internal-tech-leaks]]).

## 9. Tests

- **Unitaires purs** : normalisation nom → (prénom, nom) avec accents/particules ; génération de
  candidats par pattern ; inférence de pattern depuis un couple (nom, email) connu ; dédup décideurs
  (LLM vs INSEE, INSEE prime).
- **Intégration** : `resolve_and_enrich` avec un `SmtpProbe` mocké (Cluster B) — scénarios :
  pattern inféré → 1er candidat deliverable ; catch-all → risky ; aucun deliverable → pas d'email.

## 10. Cohérence avec les invariants prod-ready

- 4-sources sync sur `/v2/leads/extract` (`is_decision_maker`).
- sync == async : résolution décideurs appelée dans `leads_extract_inner` ET le sweeper.
- 4 lieux frontend : type TS + badge `LeadResultBody` + i18n FR + i18n EN.
- Jamais de retour vide silencieux : décideurs sans email conservés + annotés.
- Pas de stub : résolution + inférence + vérification livrées d'un bloc ([[no-stubs-disguised-as-features]],
  [[no-deferred-work]]).
- Respect [[linkedin-no-direct-scraping]] : aucune requête vers linkedin.com.

## 11. Risques & points d'attention

- **Volume SMTP** : cap 4 candidats/décideur + arrêt au 1er deliverable + cache Cluster B.
- **Noms composés / particules** : inférence prénom/nom best-effort (particules en tête ignorées) ;
  documenté, accepté pour du matching d'email.
- **Catch-all** : pattern canonique en `risky`, jamais `deliverable` faussement.
- **Domaine email ≠ domaine web** : on privilégie le domaine des emails réellement trouvés sur le
  site avant de retomber sur le domaine du prospect.
