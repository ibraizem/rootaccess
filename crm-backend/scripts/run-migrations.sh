#!/usr/bin/env bash
# =============================================================================
# Allax CRM — migrations avant livraison (non interactif)
#
# Usage (depuis la racine du repo ou crm-backend/) :
#   ./crm-backend/scripts/run-migrations.sh
#   cd crm-backend && ./scripts/run-migrations.sh
#
# Prérequis : PostgreSQL joignable (docker compose up -d dans crm-backend).
# Idempotent : prisma migrate deploy + SQL complémentaire IF NOT EXISTS.
# =============================================================================

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

load_env() {
  if [[ -f .env ]]; then
    set -a
    # shellcheck disable=SC1091
    source .env
    set +a
    echo "  → variables chargées depuis .env"
  elif [[ -f .env.development ]]; then
    set -a
    # shellcheck disable=SC1091
    source .env.development
    set +a
    echo "  → variables chargées depuis .env.development"
  else
    echo "  ⚠️  Aucun .env ni .env.development — DATABASE_URL doit être exporté"
  fi
}

echo "═══════════════════════════════════════════════════════════"
echo "🚀 Migrations Allax CRM (Prisma)"
echo "═══════════════════════════════════════════════════════════"
echo ""

load_env

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "❌ DATABASE_URL non défini."
  echo "   Copiez .env.development vers .env ou exportez DATABASE_URL."
  echo "   Exemple : postgresql://postgres:provider2024@localhost:5433/devlink_crm"
  echo "   Puis : cd crm-backend && docker compose up -d"
  exit 1
fi

# Masquer le mot de passe dans les logs
DB_DISPLAY="${DATABASE_URL%%\?*}"
echo "   Cible : ${DB_DISPLAY}"
echo ""

echo "── Vérification connexion PostgreSQL ──"
if ! npx prisma db execute --stdin <<'SQL' >/dev/null 2>&1; then
SELECT 1;
SQL
  echo "❌ Impossible de joindre la base (prisma db execute)."
  echo "   Vérifiez DATABASE_URL, que Postgres tourne, et le port (souvent 5433 en local)."
  echo "   cd crm-backend && docker compose up -d"
  exit 1
fi
echo "  ✓ Connexion OK"
echo ""

echo "── prisma migrate deploy ──"
npx prisma migrate deploy
echo ""

# Complément idempotent si la migration Prisma n'a pas encore été enregistrée
# mais que le schéma attend AgentRun (ex. db push partiel).
SUPPLEMENTAL="$ROOT_DIR/prisma/sql-supplemental/20260525_agent_run_idempotent.sql"
if [[ -f "$SUPPLEMENTAL" ]]; then
  echo "── SQL complémentaire (idempotent) ──"
  npx prisma db execute --file "$SUPPLEMENTAL"
  echo ""
fi

echo "── prisma generate ──"
npx prisma generate
echo ""

echo "── Vérification table AgentRun ──"
AGENT_RUN_EXISTS="$(node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.\$queryRaw\`SELECT EXISTS (
  SELECT 1 FROM information_schema.tables
  WHERE table_schema = 'public' AND table_name = 'AgentRun'
) AS ok\`
  .then(r => { process.stdout.write(r[0].ok ? 'yes' : 'no'); })
  .catch(() => { process.stdout.write('no'); })
  .finally(() => p.\$disconnect());
" 2>/dev/null || echo -n no)"

if [[ "$AGENT_RUN_EXISTS" == "yes" ]]; then
  echo "  ✓ Table AgentRun présente"
else
  echo "── Application SQL AgentRun (fallback idempotent) ──"
  npx prisma db execute --stdin <<'SQL'
CREATE TABLE IF NOT EXISTS "AgentRun" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "persona" TEXT NOT NULL,
    "input" TEXT NOT NULL,
    "output" JSONB,
    "status" TEXT NOT NULL,
    "campaignId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AgentRun_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "AgentRun_workspaceId_createdAt_idx" ON "AgentRun"("workspaceId", "createdAt");
CREATE INDEX IF NOT EXISTS "AgentRun_userId_createdAt_idx" ON "AgentRun"("userId", "createdAt");
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AgentRun_workspaceId_fkey') THEN
    ALTER TABLE "AgentRun" ADD CONSTRAINT "AgentRun_workspaceId_fkey"
      FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AgentRun_userId_fkey') THEN
    ALTER TABLE "AgentRun" ADD CONSTRAINT "AgentRun_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
SQL
  AGENT_RUN_EXISTS="$(node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.\$queryRaw\`SELECT EXISTS (
  SELECT 1 FROM information_schema.tables
  WHERE table_schema = 'public' AND table_name = 'AgentRun'
) AS ok\`
  .then(r => { process.stdout.write(r[0].ok ? 'yes' : 'no'); })
  .catch(() => { process.stdout.write('no'); })
  .finally(() => p.\$disconnect());
" 2>/dev/null || echo -n no)"
  if [[ "$AGENT_RUN_EXISTS" != "yes" ]]; then
    echo "❌ Table AgentRun absente après migrations."
    exit 1
  fi
  echo "  ✓ Table AgentRun créée (fallback)"
fi

echo ""
echo "═══════════════════════════════════════════════════════════"
echo "✅ Migrations CRM terminées"
echo "═══════════════════════════════════════════════════════════"
