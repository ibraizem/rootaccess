#!/usr/bin/env bash
set -euo pipefail

# Détecte l'IP LAN de la machine et génère les fichiers .env.local
# pour que le CRM soit accessible depuis d'autres PCs sur le réseau.
#
# Usage:
#   ./scripts/detect-lan-ip.sh          # détecte + écrit .env.local
#   LAN_IP=192.168.1.42 ./scripts/detect-lan-ip.sh  # force une IP
#   ./scripts/detect-lan-ip.sh --dry    # affiche seulement l'IP détectée

CDIR="$(cd "$(dirname "$0")/.." && pwd)"

detect_ip() {
  # Cherche une IP LAN (192.168.*, 10.*, 172.16-31.*)
  ip=$(ip -4 -o addr show scope global 2>/dev/null \
    | awk '{print $4}' | cut -d/ -f1 \
    | grep -E '^(10\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.)' \
    | head -1)
  echo "${ip:-127.0.0.1}"
}

if [ "${1:-}" = "--dry" ]; then
  detect_ip
  exit 0
fi

LAN_IP="${LAN_IP:-$(detect_ip)}"

echo "LAN IP détectée : $LAN_IP"

# --- crm-frontend/.env.local ---
FRONT_ENV="$CDIR/crm-frontend/.env.local"
cat > "$FRONT_ENV" <<ENVEOF
# Accès LAN — généré par scripts/detect-lan-ip.sh le $(date +%Y-%m-%d)
# Réexecute ce script si l'IP change (DHCP).
VITE_API_URL=http://${LAN_IP}:3001/api
VITE_AUTH_URL=http://${LAN_IP}:3001/api/auth
VITE_RA_API_URL=http://${LAN_IP}:3001/api/allax
ENVEOF
echo "✓ $FRONT_ENV écrit"

# --- crm-backend/.env.local (override BETTER_AUTH_URL) ---
BACK_ENV="$CDIR/crm-backend/.env.local"
cat > "$BACK_ENV" <<ENVEOF
# Accès LAN — généré par scripts/detect-lan-ip.sh le $(date +%Y-%m-%d)
BETTER_AUTH_URL=http://${LAN_IP}:3001
ENVEOF
echo "✓ $BACK_ENV écrit"

echo ""
echo "═══ Redémarrage nécessaire ═══"
echo "  backend :  cd crm-backend && npm run start:dev"
echo "  frontend : cd crm-frontend && npm run dev"
echo "  Accès depuis un autre PC : http://${LAN_IP}:3002"
