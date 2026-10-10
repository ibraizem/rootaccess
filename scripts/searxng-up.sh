#!/usr/bin/env bash
# Lance / arrête le stack SearXNG self-host.
#
# Usage :
#   ./scripts/searxng-up.sh         # up + tail logs jusqu'au ready
#   ./scripts/searxng-up.sh down    # arrête + supprime containers
#   ./scripts/searxng-up.sh logs    # tail des logs

set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/searxng" && pwd)"
cd "$DIR"

# Détection docker compose (v1) vs docker-compose (v2 plugin).
if docker compose version &>/dev/null; then
  DC="docker compose"
elif command -v docker-compose &>/dev/null; then
  DC="docker-compose"
else
  echo "❌ Ni 'docker compose' ni 'docker-compose' n'est disponible." >&2
  exit 1
fi

case "${1:-up}" in
  up|start)
    echo "▶  Lancement du stack SearXNG (Redis + SearXNG)…"
    $DC up -d
    echo ""
    echo "⏳ Attente du healthcheck SearXNG (port 8888)…"
    for i in $(seq 1 30); do
      if curl -s -f -o /dev/null "http://localhost:8888/healthz"; then
        echo "✅ SearXNG prêt sur http://localhost:8888"
        echo ""
        echo "Ajoute dans ton .env :"
        echo "    SEARXNG_URL=http://localhost:8888"
        echo ""
        echo "Logs : ./scripts/searxng-up.sh logs"
        echo "Stop : ./scripts/searxng-up.sh down"
        exit 0
      fi
      sleep 1
    done
    echo "⚠ Healthcheck non atteint après 30s — vérifier ./scripts/searxng-up.sh logs"
    exit 1
    ;;
  down|stop)
    echo "⏹  Arrêt du stack SearXNG…"
    $DC down
    ;;
  logs)
    $DC logs -f --tail=80
    ;;
  restart)
    $DC restart
    ;;
  *)
    echo "Usage: $0 {up|down|logs|restart}" >&2
    exit 2
    ;;
esac
