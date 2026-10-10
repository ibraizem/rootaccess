-- Déduplication des leads Allax par MAGASIN (et non par domaine).
-- Avant : @@unique([workspaceId, allaxDomain]) → les enseignes GMS partageant
-- un domaine (216 Carrefour sur carrefour.fr, etc.) s'écrasaient en 1 lead.
-- Désormais : clé magasin `allaxStoreKey` = id explicite (place_id/store_key)
-- sinon composite `domaine::raison_sociale::adresse(ou ville)`.
--
-- Idempotent (IF [NOT] EXISTS) pour pouvoir être ré-appliquée après un échec
-- partiel (cf. P3018) via `prisma migrate resolve --rolled-back` puis deploy.

ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "allaxStoreKey" TEXT;

-- Backfill composite des leads existants, IDENTIQUE à computeAllaxStoreKey()
-- (3 segments, lower()). Les collisions héritées — mêmes raison sociale/adresse
-- SANS domaine, que l'ancienne clé tolérait via des allaxDomain NULL — sont
-- désambiguïsées par un suffixe `::dupN` pour permettre l'index unique.
WITH keyed AS (
  SELECT
    "id",
    lower(
      coalesce("allaxDomain", '') || '::' ||
      coalesce("company", '')     || '::' ||
      coalesce(nullif("address", ''), "city", '')
    ) AS base,
    row_number() OVER (
      PARTITION BY
        "workspaceId",
        lower(
          coalesce("allaxDomain", '') || '::' ||
          coalesce("company", '')     || '::' ||
          coalesce(nullif("address", ''), "city", '')
        )
      ORDER BY "id"
    ) AS rn
  FROM "Lead"
)
UPDATE "Lead" l
SET "allaxStoreKey" = keyed.base || CASE WHEN keyed.rn > 1 THEN '::dup' || keyed.rn::text ELSE '' END
FROM keyed
WHERE l."id" = keyed."id";

-- Bascule de la contrainte d'unicité de allaxDomain vers allaxStoreKey.
DROP INDEX IF EXISTS "Lead_workspaceId_allaxDomain_key";
CREATE UNIQUE INDEX IF NOT EXISTS "Lead_workspaceId_allaxStoreKey_key" ON "Lead"("workspaceId", "allaxStoreKey");

-- allaxDomain reste une colonne (affichage/regroupement) → index simple.
CREATE INDEX IF NOT EXISTS "Lead_workspaceId_allaxDomain_idx" ON "Lead"("workspaceId", "allaxDomain");
