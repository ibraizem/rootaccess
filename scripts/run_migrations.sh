#!/bin/bash
# Script pour exécuter toutes les migrations SQL dans l'ordre.
#
# Toutes les migrations sont idempotentes (CREATE TABLE IF NOT EXISTS,
# ALTER TABLE ... ADD COLUMN IF NOT EXISTS, etc.) — safe à re-lancer.
#
# Connexion : prend DATABASE_URL si défini, sinon fallback aux defaults
# RootAccess (postgres@localhost:5432/neuro_db, password provider2024).

set -e  # Arrêter à la première erreur (sauf si bypass = 1)

# Permet à l'utilisateur d'override via env var pour CI / autres environnements.
DB_USER="${DB_USER:-postgres}"
DB_PASSWORD="${DB_PASSWORD:-provider2024}"
DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5432}"
DB_NAME="${DB_NAME:-neuro_db}"

echo "═══════════════════════════════════════════════════════════"
echo "🚀 Exécution des migrations RootAccess"
echo "   → cible : $DB_USER@$DB_HOST:$DB_PORT/$DB_NAME"
echo "═══════════════════════════════════════════════════════════"
echo ""

# Liste ordonnée : 000_safe_init en premier (crée les tables base), puis
# toutes les migrations datées par timestamp ascendant.
#
# Note : on n'inclut PAS `000_init_rootaccess_sota.sql` (destructif : DROP
# SCHEMA public CASCADE) ni les `seed_*` (à appliquer manuellement après init).
MIGRATIONS=(
    "migrations/000_safe_init.sql"
    "migrations/20260219_admin_init.sql"
    "migrations/20260219_api_keys_table.sql"
    "migrations/20260220_add_stripe_columns.sql"
    "migrations/20260220_api_keys_advanced.sql"
    "migrations/20260220_api_keys_advanced_v2.sql"
    "migrations/20260222_create_admin_users.sql"
    "migrations/20260222_create_missing_apis.sql"
    "migrations/20260222_fix_api_logs.sql"
    "migrations/20260222_performance_indexes.sql"
    "migrations/20260222_rootaccess_apis.sql"
    "migrations/20260223_create_models_table.sql"
    "migrations/20260515_corpus_multitenancy.sql"
    "migrations/20260515_create_answers_permalinks.sql"
    "migrations/20260515_create_conversations.sql"
    "migrations/20260515_create_corpus_rag.sql"
    "migrations/20260515_create_maps_jobs.sql"
    "migrations/20260517_byok_provider_keys.sql"
    "migrations/20260517_create_monitor_jobs.sql"
    "migrations/20260517_drop_subscription_cols.sql"
    "migrations/20260518_user_preferences.sql"
    "migrations/20260519_admin_provider_keys.sql"
    "migrations/20260520_recreate_answers_for_permalinks.sql"
    "migrations/20260520_create_leads_tables.sql"
    "migrations/20260521_search_cache_table.sql"
    "migrations/20260521_leads_global_dedup.sql"
    "migrations/20260521_create_org_connectors.sql"
    "migrations/20260522_leads_jobs_export_config.sql"
    "migrations/20260522_leads_add_leads_job_id.sql"
    "migrations/20260523_create_workspaces.sql"
    "migrations/20260523_create_research_sessions.sql"
    "migrations/20260523_free_leads_attempts.sql"
    "migrations/20260522_research_sessions_answer_html.sql"
    "migrations/20260524_uuid_to_text.sql"
    "migrations/20260524_re_add_subscription_tier.sql"
    "migrations/20260524_allax_saas_serviceaccount.sql"
    "migrations/20260525_create_solar_jobs.sql"
)

FAILED=0
APPLIED=0
SKIPPED=0

for migration in "${MIGRATIONS[@]}"; do
    if [ ! -f "$migration" ]; then
        echo "  ⚠️  $migration → fichier manquant, skip"
        SKIPPED=$((SKIPPED+1))
        continue
    fi

    name=$(basename "$migration" .sql)
    printf "📝 %-55s " "$name"

    OUTPUT=$(PGPASSWORD="$DB_PASSWORD" psql \
        -U "$DB_USER" \
        -h "$DB_HOST" \
        -p "$DB_PORT" \
        -d "$DB_NAME" \
        -v ON_ERROR_STOP=0 \
        -f "$migration" 2>&1)
    RC=$?

    if [ $RC -eq 0 ]; then
        # Compte les CREATE/ALTER appliqués vs NOTICE (= déjà présent, idempotent skip)
        CREATED=$(echo "$OUTPUT" | grep -cE "^(CREATE|ALTER|INSERT|UPDATE|COMMENT|DROP)" || true)
        NOTICES=$(echo "$OUTPUT" | grep -c "already exists" || true)
        if [ "$CREATED" -gt 0 ]; then
            echo "✅ $CREATED ops"
        elif [ "$NOTICES" -gt 0 ]; then
            echo "↺ déjà présent ($NOTICES)"
        else
            echo "↺ no-op"
        fi
        APPLIED=$((APPLIED+1))
    else
        echo "❌ erreur"
        echo "$OUTPUT" | grep -E "ERROR|FATAL" | head -3 | sed 's/^/      /'
        FAILED=$((FAILED+1))
    fi
done

echo ""
echo "═══════════════════════════════════════════════════════════"
echo "Résumé : ✅ $APPLIED appliquées · ❌ $FAILED échouées · ⚠️  $SKIPPED skipped"
echo "═══════════════════════════════════════════════════════════"

if [ $FAILED -gt 0 ]; then
    exit 1
fi

echo ""
echo "Vérification finale — tables critiques présentes :"
# Tables vraiment créées (les migrations corpus_multitenancy/answers_permalinks/
# api_keys_advanced sont des ALTER, pas des CREATE — pas de check ici).
EXPECTED="organizations users api_keys api_logs scrapes crawls searches answers documents maps_jobs conversations conversation_turns corpora corpus_chunks corpus_documents byok_provider_keys user_preferences admin_provider_keys monitor_jobs models admin_users usage_summaries"
for t in $EXPECTED; do
    exists=$(PGPASSWORD="$DB_PASSWORD" psql -U "$DB_USER" -h "$DB_HOST" -p "$DB_PORT" -d "$DB_NAME" -tA -c "SELECT EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='$t');" 2>/dev/null)
    if [ "$exists" = "t" ]; then
        printf "  ✅ %s\n" "$t"
    else
        printf "  ❌ %s MANQUANTE\n" "$t"
    fi
done
