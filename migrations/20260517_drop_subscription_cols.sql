-- Migration : Suppression des colonnes d'abonnement Stripe (passage 100% PAYG)
--
-- Le modèle PAYG (Pay-As-You-Go) est désormais la seule offre :
-- les tiers Free/Pro/Enterprise sont déterminés automatiquement par
-- `credits_total` (cf. crates/neuro-api/src/utils/rate_limits.rs).
-- Les colonnes `subscription_*` et `current_period_end` deviennent orphelines.
--
-- On garde `stripe_customer_id` car le Billing Portal et l'achat de crédits
-- (Pay-As-You-Go via /billing/add-funds) en ont besoin.

ALTER TABLE organizations
    DROP COLUMN IF EXISTS stripe_subscription_id,
    DROP COLUMN IF EXISTS subscription_status,
    DROP COLUMN IF EXISTS current_period_end;

-- `subscription_tier` était utilisée dans le code mais jamais créée par les
-- migrations précédentes — DROP IF EXISTS est sûr.
ALTER TABLE organizations
    DROP COLUMN IF EXISTS subscription_tier;

-- Aligner le default de credits sur le pricing public (€2 free credits).
-- L'INSERT du handler signup spécifie déjà la valeur, donc cet ALTER ne
-- corrige que les éventuelles créations par d'autres voies (seeds, scripts).
ALTER TABLE organizations
    ALTER COLUMN credits_remaining SET DEFAULT 2.0,
    ALTER COLUMN credits_total SET DEFAULT 2.0;
