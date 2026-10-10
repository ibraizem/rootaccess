# Cluster B — Vérification de contactabilité des emails (Allax Lead V2)

- **Date** : 2026-05-31
- **Produit** : Allax Lead — pipeline premium `/v2/leads/*` (plan Max)
- **Périmètre** : Cluster B de la roadmap d'enrichissement. Fait suite à Cluster A (enrichissement firmographique INSEE + sources) déjà livré.
- **Statut** : design validé, prêt pour plan d'implémentation.

---

## 1. Contexte & problème

Aujourd'hui la seule vérification d'email du pipeline est `LeadExtractor::verify_email_mx`
(`crates/neuro-lib/src/lead_extractor.rs`) : un **lookup MX binaire** qui **drop** l'email si le
domaine n'a pas de MX (et accepte par fallback `true` si le resolver système est introuvable).
`extract_email` ne garde par ailleurs que le **premier** email trouvé. Aucun statut ni score de
confiance n'est exposé sur le contact.

Pour un produit premium vendu à des directeurs commerciaux à 0,25 €/contact, livrer des emails
non vérifiés (qui bounce) détruit la crédibilité. Le MX seul prouve que le domaine accepte du
mail, **pas que la boîte existe**. Cluster B remplace ce signal faible par une **vraie vérification
de délivrabilité** avec statut et confiance, exposée sur chaque contact, sans jamais droper
silencieusement.

## 2. Décisions de design (validées)

| # | Décision | Choix retenu |
|---|----------|--------------|
| Méthode | Profondeur de vérif | **SMTP self-host complet** : syntaxe + MX + sonde SMTP RCPT TO + catch-all + jetable + rôle |
| Moteur | Implémentation | **Auto-implémenté** (tokio SMTP + hickory MX + listes locales). PAS `check-if-email` (licence **AGPL-3.0** incompatible SaaS propriétaire) |
| Egress | Port 25 sortant | **Prod dispose (ou disposera) du port 25**. Le dev-box le bloque (faux négatif local). Sans egress → statut `unknown` propre, jamais de faux `deliverable` |
| Gating | Où | **V2 premium uniquement** (`config.is_premium`). V1 garde son MX-only |
| Invalides | Drop vs annoter | **Garder + annoter** (jamais de drop silencieux). Un contact dont le SEUL canal est un email `invalid` (ni téléphone ni autre) **n'est pas facturé** |
| Cache | Store | **Redis** (réutilise le pattern du cache SIREN du Cluster A) |

## 3. Périmètre

**Dans le périmètre :**
- Module vérificateur `email_verify` (neuro-lib) : pipeline syntaxe → rôle → jetable → MX → SMTP
  RCPT TO → catch-all, derrière un trait de transport SMTP mockable.
- Modèle `EmailVerification` (statut + confiance + sous-signaux).
- Cache Redis `emailverif:{email}` et `catchall:{domaine}`.
- Câblage V2 (sync `leads_extract_inner` + async sweeper), annotation des `LeadContact`.
- Règle de facturation : ne pas compter un contact dont l'unique canal est un email `invalid`.
- Identité de sonde SMTP via variable d'environnement.
- Surface publique : utoipa, frontend (badge statut), i18n FR/EN, page produit.
- Tests unitaires + transport SMTP mocké.

**Hors périmètre :**
- V1 (`/v1/leads/*`) reste sur `verify_email_mx` actuel.
- Vérification de numéros de téléphone (autre signal, autre cluster).
- Découverte/guessing d'emails (`prénom.nom@`) — relève du Cluster C (décideurs).
- Warm-up / rotation d'IP d'envoi (ops infra, pas code applicatif).

## 4. Le vérificateur — `crates/neuro-lib/src/email_verify.rs`

### 4.1 Pipeline

Fonction `verify_email(email: &str, transport: &dyn SmtpProbe) -> EmailVerification` :

1. **Syntaxe** — regex RFC stricte. Échec → `invalid` (confidence 0.0), arrêt.
2. **Rôle** — local-part ∈ liste (`info`, `contact`, `sales`, `support`, `admin`, `hello`,
   `bonjour`, `commercial`, `service`, `accueil`, `webmaster`, `office`…) → `is_role = true`
   (n'invalide pas, pénalise la confiance).
3. **Jetable** — domaine ∈ liste locale embarquée (mailinator, yopmail, guerrillamail, jetable.org…)
   → `is_disposable = true`, statut `invalid`.
4. **MX** — `hickory_resolver` (déjà dépendance neuro-lib). Aucun MX → `invalid`, arrêt.
5. **SMTP RCPT TO** — via le trait `SmtpProbe` (voir 4.2) : connexion MX:25, `EHLO <helo_domain>`,
   `MAIL FROM:<probe_sender>`, `RCPT TO:<cible>`. Code `250/251` → boîte existe ; `550/551/553` →
   rejet (`invalid`) ; `4xx`/timeout/connexion KO → `unknown`.
6. **Catch-all** — si l'étape 5 réussit, sonder une adresse aléatoire improbable `@domaine`. Acceptée
   (250) → `is_catch_all = true` → statut `risky` (la boîte ciblée ne peut être confirmée).

### 4.2 Transport mockable

```rust
#[async_trait]
pub trait SmtpProbe: Send + Sync {
    /// Tente un RCPT TO pour `address` via le MX `mx_host`. Retourne le code de
    /// réponse SMTP (ou une erreur transport mappée).
    async fn probe_rcpt(&self, mx_host: &str, address: &str) -> SmtpProbeOutcome;
}
```

`SmtpProbeOutcome ∈ { Accepted, Rejected, Unknown }`. L'impl réelle `TokioSmtpProbe` parle SMTP en
TCP brut (port 25). En test, un `MockSmtpProbe` retourne des outcomes scriptés → le pipeline est
testable sans réseau.

### 4.3 Identité de sonde

`helo_domain` et `probe_sender` (MAIL FROM) lus depuis des **variables d'environnement** (ex
`EMAIL_VERIFY_HELO_DOMAIN`, `EMAIL_VERIFY_SENDER`). Valeurs par défaut sûres si absentes. **Aucun
nouveau fichier de config** ([[no-invented-config-files]]).

## 5. Modèle statut & confiance

```rust
pub enum EmailStatus { Deliverable, Risky, Invalid, Unknown }

pub struct EmailVerification {
    pub status: EmailStatus,
    pub confidence: f32,      // 0.0..1.0
    pub is_role: bool,
    pub is_disposable: bool,
    pub is_catch_all: bool,
    pub mx_found: bool,
}
```

Barème de confiance indicatif : `deliverable` non-rôle non-catchall = **0.95** ; `deliverable`
mais `is_role` = **0.7** ; `risky` (catch-all) = **0.5** ; `unknown` = **0.3** ; `invalid` = **0.0**.

## 6. Cache Redis

Réutilise l'idiome SETEX/GET du Cluster A (`enrich_company`) :
- `emailverif:{email}` → `EmailVerification` (JSON), TTL **~30 j**.
- `catchall:{domaine}` → `bool`, TTL **~30 j** : **une seule sonde catch-all par domaine** (protection
  réputation IP, gain de latence).
Erreurs Redis tolérées (miss → re-vérif). Partagé API sync + worker async.

## 7. Câblage V2 (sync + async, parité)

- **Sync** : dans `leads_extract_inner`, bloc `if config.is_premium`, après collecte des contacts
  et enrichissement Cluster A : pour chaque `LeadContact` ayant un email, appeler le vérificateur
  (caché) et **annoter** le contact. Jamais de drop.
- **Async** : même étage dans `leads_export_sweeper` (invariant sync == async).
- **Nouveaux champs `LeadContact`** : `email_status: Option<String>`, `email_confidence: Option<f32>`,
  `email_is_role: Option<bool>`.
- **Facturation** : le comptage facturable exclut les contacts dont l'unique canal exploitable est un
  email `invalid` (ni `phone`, ni autre canal). `ExtractStats.contacts_found` et `cost` reflètent ce
  comptage filtré. Les contacts restent présents dans la réponse (transparence), seul le **billable
  count** change.

## 8. Surface publique

- **utoipa** : MAJ schéma `LeadContact` (3 nouveaux champs). 4-sources sync.
- **Frontend** `LeadResultBody.tsx` : badge de statut email par contact (✓ délivrable / ~ risqué /
  ✗ invalide / ? inconnu) + indicateur rôle. Types TS étendus.
- **i18n FR + EN** : libellés des statuts. Aucun texte hardcodé ([[i18n-fr-en-mandatory]]).
- **Page produit** : argument "emails vérifiés à la source, pas de bounce" — ton directeurs
  commerciaux ([[allax-audience-ceo-sales-director]]), sans fuite tech ([[no-internal-tech-leaks]] :
  pas de "sonde SMTP", "port 25" ; dire "vérification de délivrabilité").

## 9. Tests

- **Unitaires purs** : regex syntaxe (valides/invalides), détection rôle, détection jetable, barème
  de confiance, mapping codes SMTP → statut.
- **Pipeline avec `MockSmtpProbe`** : scénarios `Accepted` (deliverable), `Rejected` (invalid),
  `Unknown` (greylist/timeout), catch-all (random accepté → risky).
- **Pas de test SMTP réseau réel** (port 25 indisponible en CI) — couvert par le mock.

## 10. Cohérence avec les invariants prod-ready

- 4-sources sync sur `/v2/leads/extract` (router + utoipa + handler + frontend) pour les nouveaux
  champs `LeadContact`.
- sync == async : vérification appelée dans `leads_extract_inner` ET le sweeper.
- 4 lieux frontend : type TS + rendu `LeadResultBody` + i18n FR + i18n EN.
- Pas de fichier de config inventé : identité de sonde via env.
- Jamais de retour vide silencieux : emails invalides conservés + annotés ([[scraping-is-the-moat]]).
- Pas de stub : pipeline complet (syntaxe → catch-all) livré d'un bloc ([[no-stubs-disguised-as-features]],
  [[no-deferred-work]]).

## 11. Risques & points d'attention

- **Réputation IP** : sonde catch-all unique par domaine (cache), rate-limit des sondes, identité
  MAIL FROM dédiée. Greylisting (`4xx`) → `unknown`, jamais `invalid` (pas de faux négatif).
- **Port 25** : requis en prod (confirmé). Egress absent → `unknown` propre, pas de faux `deliverable`.
- **Latence** : la sonde SMTP est lente (connexion + handshake) → cache agressif (30 j) + exécution
  surtout dans le pipeline async pour les gros volumes.
- **Faux positifs catch-all** : certains serveurs acceptent tout puis bounce ; `risky` (pas
  `deliverable`) communique honnêtement l'incertitude.
