-- Re-ajoute `subscription_tier` + colonnes liées à la free période 14 jours,
-- dropped à tort par 20260517_drop_subscription_cols.sql.
--
-- Le code Rust (auth/handlers.rs login/register/me, admin.rs, entities.rs)
-- continue de lire/écrire `subscription_tier`. Sans cette colonne, tout SELECT
-- qui la mentionne échoue → login HTTP 500.
--
-- IMPORTANT : idempotent (IF NOT EXISTS) pour pouvoir être rejouée au boot.

-- 1. subscription_tier : niveau d'offre commerciale (free | starter | pro | enterprise).
ALTER TABLE organizations
    ADD COLUMN IF NOT EXISTS subscription_tier TEXT NOT NULL DEFAULT 'free';

-- 2. trial_ends_at : date de fin de la free période (14 jours par défaut au signup).
--    NULL = pas en trial (compte payant ou expiré).
ALTER TABLE organizations
    ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ;

-- 3. Backfill : les organisations existantes en tier "free" sans trial_ends_at
--    se voient attribuer 14 jours à compter de maintenant. Les autres tiers
--    restent à NULL.
UPDATE organizations
   SET trial_ends_at = NOW() + INTERVAL '14 days'
 WHERE subscription_tier = 'free' AND trial_ends_at IS NULL;

-- 4. Index pour les jobs de cleanup / notification d'expiration trial.
CREATE INDEX IF NOT EXISTS idx_organizations_trial_ends_at
    ON organizations(trial_ends_at)
 WHERE trial_ends_at IS NOT NULL;
