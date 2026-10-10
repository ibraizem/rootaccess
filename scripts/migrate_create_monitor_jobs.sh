#!/bin/bash
# Migration : création de la table `monitor_jobs` (trigger-based monitoring).
#
# Crée la table + les 4 index requis par le scheduler worker. Vérifie ensuite
# que la table existe bien avant de retourner.

set -euo pipefail

DB_USER="${DB_USER:-postgres}"
DB_PASSWORD="${DB_PASSWORD:-provider2024}"
DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5432}"
DB_NAME="${DB_NAME:-neuro_db}"
MIGRATION="migrations/20260517_create_monitor_jobs.sql"

PSQL() {
    PGPASSWORD="$DB_PASSWORD" psql \
        -U "$DB_USER" \
        -h "$DB_HOST" \
        -p "$DB_PORT" \
        -d "$DB_NAME" \
        "$@"
}

cd "$(dirname "$0")/.."

if [ ! -f "$MIGRATION" ]; then
    echo "❌ Fichier introuvable : $MIGRATION"
    exit 1
fi

echo "═══════════════════════════════════════════════════════════"
echo "📅  CREATE TABLE monitor_jobs (trigger-based monitoring)"
echo "═══════════════════════════════════════════════════════════"
echo ""
echo "Base    : $DB_NAME @ $DB_HOST:$DB_PORT"
echo "User    : $DB_USER"
echo "Fichier : $MIGRATION"
echo ""

# --- Pré-check : la table existe déjà ? ---
EXISTS=$(PSQL -At -c "
    SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'monitor_jobs'
    );
" 2>/dev/null || echo "f")

if [ "$EXISTS" = "t" ]; then
    echo "ℹ️  Table monitor_jobs existe déjà — migration idempotente (CREATE IF NOT EXISTS)."
    echo ""
fi

# --- Exécution ---
echo "▶️  Exécution de la migration…"
PSQL -v ON_ERROR_STOP=1 -f "$MIGRATION"
echo ""

# --- Vérification post-migration ---
echo "✅ Vérification :"
echo ""
echo "  Colonnes :"
PSQL -At -c "
    SELECT column_name || ' (' || data_type || COALESCE(' NOT NULL', '') || ')'
    FROM information_schema.columns
    WHERE table_name = 'monitor_jobs'
    ORDER BY ordinal_position;
" | sed 's/^/    - /' || true

echo ""
echo "  Index :"
PSQL -At -c "
    SELECT indexname
    FROM pg_indexes
    WHERE tablename = 'monitor_jobs'
    ORDER BY indexname;
" | sed 's/^/    - /' || true

echo ""
echo "  Lignes existantes :"
COUNT=$(PSQL -At -c "SELECT COUNT(*) FROM monitor_jobs;" 2>/dev/null || echo "?")
echo "    $COUNT"

echo ""
echo "═══════════════════════════════════════════════════════════"
echo "✅  Done. Le scheduler démarrera automatiquement au prochain"
echo "    'cargo run -p neuro-api' (tick toutes les MONITOR_TICK_SECS s)."
echo "═══════════════════════════════════════════════════════════"
