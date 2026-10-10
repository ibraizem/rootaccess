-- Migration : Ajout du support Stripe pour les Organisations
-- Ajoute les colonnes pour le Customer ID, l'Abonnement et le Statut

ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS subscription_status TEXT NOT NULL DEFAULT 'free', -- 'free', 'pro', 'enterprise'
ADD COLUMN IF NOT EXISTS current_period_end TIMESTAMPTZ;

-- Index pour recherche rapide par customer_id (utile pour les webhooks Stripe)
CREATE INDEX IF NOT EXISTS idx_orgs_stripe_customer ON organizations(stripe_customer_id);
