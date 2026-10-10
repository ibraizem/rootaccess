-- Billing redesign 2026 : add-ons à la carte + crédits data PAYG
-- 1. Ajoute CRM_BASE à l'enum AllaxPlan
-- 2. Ajoute enum AllaxAddon
-- 3. Ajoute colonnes addons/credits à SaasSubscription
-- 4. Migre les anciens plans (SOLO/GROWTH/SCALE) → CRM_BASE

-- 1. Extend AllaxPlan enum with CRM_BASE
ALTER TYPE "AllaxPlan" ADD VALUE IF NOT EXISTS 'CRM_BASE' BEFORE 'SOLO';

-- 2. Create AllaxAddon enum
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AllaxAddon') THEN
    CREATE TYPE "AllaxAddon" AS ENUM ('AI_AGENTS', 'VOICE_AGENT', 'ARTISAN_RENO', 'SOCIAL_AGENT');
  END IF;
END$$;

-- 3. Add columns to SaasSubscription
ALTER TABLE "SaasSubscription" ADD COLUMN IF NOT EXISTS "allaxAddons" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "SaasSubscription" ADD COLUMN IF NOT EXISTS "totalDataCredits" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "SaasSubscription" ADD COLUMN IF NOT EXISTS "usedDataCredits" INTEGER NOT NULL DEFAULT 0;

-- 4. Migrate existing subscriptions: SOLO/GROWTH/SCALE → CRM_BASE
UPDATE "SaasSubscription"
SET
  "allaxPlan" = 'CRM_BASE',
  "notes" = CONCAT('Migrated from ', "allaxPlan"::TEXT, ' on 2026-06-14')
WHERE "allaxPlan" IN ('SOLO', 'GROWTH', 'SCALE');
