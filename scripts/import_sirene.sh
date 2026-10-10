#!/usr/bin/env bash
# Import idempotent du registre INSEE Stock Unité Légale dans PostgreSQL.
#
# Usage : ./scripts/import_sirene.sh [chemin_csv]
# Défaut : crm-backend/storage/sirene/StockUniteLegale_utf8.csv
#
# Volume : ~3,9 Go / 29,3 M lignes. À lancer hors heures de charge.
set -euo pipefail

CSV="${1:-crm-backend/storage/sirene/StockUniteLegale_utf8.csv}"
DB="${DATABASE_URL:-postgresql://postgres:provider2024@localhost:5432/neuro_db}"

if [[ ! -f "$CSV" ]]; then
  echo "❌ CSV introuvable : $CSV" >&2
  exit 1
fi

echo "→ Création table de staging…"
psql "$DB" -v ON_ERROR_STOP=1 <<'SQL'
DROP TABLE IF EXISTS sirene_staging;
CREATE UNLOGGED TABLE sirene_staging (
    siren TEXT, statutDiffusionUniteLegale TEXT, unitePurgeeUniteLegale TEXT,
    dateCreationUniteLegale TEXT, sigleUniteLegale TEXT, sexeUniteLegale TEXT,
    prenom1UniteLegale TEXT, prenom2UniteLegale TEXT, prenom3UniteLegale TEXT,
    prenom4UniteLegale TEXT, prenomUsuelUniteLegale TEXT, pseudonymeUniteLegale TEXT,
    identifiantAssociationUniteLegale TEXT, trancheEffectifsUniteLegale TEXT,
    anneeEffectifsUniteLegale TEXT, dateDernierTraitementUniteLegale TEXT,
    nombrePeriodesUniteLegale TEXT, categorieEntreprise TEXT, anneeCategorieEntreprise TEXT,
    dateDebut TEXT, etatAdministratifUniteLegale TEXT, nomUniteLegale TEXT,
    nomUsageUniteLegale TEXT, denominationUniteLegale TEXT, denominationUsuelle1UniteLegale TEXT,
    denominationUsuelle2UniteLegale TEXT, denominationUsuelle3UniteLegale TEXT,
    categorieJuridiqueUniteLegale TEXT, activitePrincipaleUniteLegale TEXT,
    nomenclatureActivitePrincipaleUniteLegale TEXT, nicSiegeUniteLegale TEXT,
    economieSocialeSolidaireUniteLegale TEXT, societeMissionUniteLegale TEXT,
    caractereEmployeurUniteLegale TEXT, activitePrincipaleNAF25UniteLegale TEXT
);
SQL

echo "→ COPY du CSV (peut prendre plusieurs minutes)…"
psql "$DB" -v ON_ERROR_STOP=1 -c "\copy sirene_staging FROM '$CSV' WITH (FORMAT csv, HEADER true)"

echo "→ Transformation vers sirene_unite_legale (actives + diffusables)…"
psql "$DB" -v ON_ERROR_STOP=1 <<'SQL'
TRUNCATE sirene_unite_legale;
INSERT INTO sirene_unite_legale (
    siren, denomination, denomination_norm, nom, prenom_usuel,
    categorie_juridique, activite_principale, tranche_effectifs,
    categorie_entreprise, etat_administratif, date_creation
)
SELECT
    siren,
    COALESCE(NULLIF(denominationUniteLegale, ''), NULLIF(nomUniteLegale, '')),
    regexp_replace(
        lower(unaccent(COALESCE(NULLIF(denominationUniteLegale, ''), NULLIF(nomUniteLegale, ''), ''))),
        '[^a-z0-9]+', ' ', 'g'
    ),
    NULLIF(nomUniteLegale, ''),
    NULLIF(prenomUsuelUniteLegale, ''),
    NULLIF(categorieJuridiqueUniteLegale, ''),
    NULLIF(activitePrincipaleUniteLegale, ''),
    NULLIF(trancheEffectifsUniteLegale, ''),
    NULLIF(categorieEntreprise, ''),
    etatAdministratifUniteLegale,
    NULLIF(dateCreationUniteLegale, '')::date
FROM sirene_staging
WHERE etatAdministratifUniteLegale = 'A'
  AND statutDiffusionUniteLegale = 'O'
ON CONFLICT (siren) DO NOTHING;

DROP TABLE sirene_staging;
SQL

COUNT=$(psql "$DB" -tAc "SELECT count(*) FROM sirene_unite_legale;")
echo "✅ Import terminé : $COUNT unités légales actives."
