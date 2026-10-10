#!/usr/bin/env bash
# Point d'entrée racine — délègue au script CRM
set -euo pipefail
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
exec "$REPO_ROOT/crm-backend/scripts/run-migrations.sh" "$@"
