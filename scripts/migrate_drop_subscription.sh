#!/bin/bash
# Migration : drop des colonnes Stripe Subscription orphelines (passage 100% PAYG).
#
# Action : DROP de subscription_tier, subscription_status, current_period_end,
# stripe_subscription_id sur la table `organizations`. stripe_customer_id est
# CONSERVÉE car utilisée par /billing/add-funds + /billing/portal.
#
# Usage :
#   ./scripts/migrate_drop_subscription.sh           # interactif (demande "yes")
#   ./scripts/migrate_drop_subscription.sh --yes     # non-interactif (CI)

set -euo pipefail

DB_USER="${DB_USER:-postgres}"
DB_PASSWORD="${DB_PASSWORD:-provider2024}"
DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5432}"
DB_NAME="${DB_NAME:-neuro_db}"
MIGRATION="migrations/20260517_drop_subscription_cols.sql"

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
echo "🧹  DROP Stripe Subscription columns (organizations)"
echo "═══════════════════════════════════════════════════════════"
echo ""
echo "Base    : $DB_NAME @ $DB_HOST:$DB_PORT"
echo "Fichier : $MIGRATION"
echo ""

echo "📋 État actuel des colonnes :"
PSQL -At -c "
    SELECT column_name, data_type
    FROM information_schema.columns
    WHERE table_name = 'organizations'
      AND column_name IN (
          'stripe_customer_id',
          'stripe_subscription_id',
          'subscription_status',
          'subscription_tier',
          'current_period_end'
      )
    ORDER BY column_name;
" | sed 's/^/   - /' || true
echo ""

# --- Confirmation ---
AUTO_YES=0
for arg in "$@"; do
    [ "$arg" = "--yes" ] && AUTO_YES=1
done

if [ "$AUTO_YES" -ne 1 ]; then
    echo "⚠️  Les colonnes suivantes vont être DROPPÉES (action irréversible) :"
    echo "       stripe_subscription_id, subscription_status, subscription_tier, current_period_end"
    echo ""
    echo "   👉 stripe_customer_id sera CONSERVÉE (utilisée par /billing/add-funds + /billing/portal)."
    echo ""
    read -r -p "Confirmer ? Tape 'yes' pour continuer : " CONFIRM
    if [ "$CONFIRM" != "yes" ]; then
        echo "❌ Annulé."
        exit 1
    fi
fi

# --- Exécution ---
echo ""
echo "▶️  Exécution de la migration…"
PSQL -v ON_ERROR_STOP=1 -f "$MIGRATION"
echo ""

# --- Vérification post-migration ---
echo "✅ Migration appliquée. Vérification :"
PSQL -At -c "
    SELECT column_name
    FROM information_schema.columns
    WHERE table_name = 'organizations'
      AND column_name IN (
          'stripe_customer_id',
          'stripe_subscription_id',
          'subscription_status',
          'subscription_tier',
          'current_period_end'
      )
    ORDER BY column_name;
" | sed 's/^/   - /' || true

echo ""
echo "═══════════════════════════════════════════════════════════"
echo "✅  Done. Seule stripe_customer_id doit rester listée ci-dessus."
echo "═══════════════════════════════════════════════════════════"
