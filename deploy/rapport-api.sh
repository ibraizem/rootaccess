#!/bin/bash
# ============================================================
# RootAccess v2 — Rapport Final de Déploiement
# ============================================================
# Génère un rapport complet de l'état du déploiement
# Usage: ./deploy/rapport-api.sh http://IP
# ============================================================

set -euo pipefail

BASE_URL="${1:-${BASE_URL:-http://localhost}}"
TOKEN="${TOKEN:-}"
REPORT="/tmp/ra-rapport-$(date +%Y%m%d_%H%M%S).md"
PASS=0
FAIL=0
TOTAL=0

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
BOLD='\033[1m'
NC='\033[0m'

check() {
    local desc="$1"
    local url="$2"
    local method="${3:-GET}"
    local data="${4:-}"
    local expect="${5:-200}"
    local timeout="${6:-15}"

    TOTAL=$((TOTAL + 1))
    local start_ms=$(($(date +%s%N) / 1000000))

    local http_code
    if [ "$method" = "GET" ]; then
        http_code=$(curl -s -o /dev/null -w "%{http_code}" --max-time "$timeout" \
            -H "Authorization: Bearer $TOKEN" \
            "$url" 2>/dev/null || echo "000")
    else
        http_code=$(curl -s -o /dev/null -w "%{http_code}" --max-time "$timeout" \
            -X "$method" \
            -H "Authorization: Bearer $TOKEN" \
            -H "Content-Type: application/json" \
            -d "$data" \
            "$url" 2>/dev/null || echo "000")
    fi

    local end_ms=$(($(date +%s%N) / 1000000))
    local latency=$((end_ms - start_ms))

    if [ "$http_code" = "$expect" ]; then
        PASS=$((PASS + 1))
        echo "| ✅ | $desc | $http_code | ${latency}ms |" >> "$REPORT"
        printf "${GREEN}  ✓${NC} %-50s %s %sms\n" "$desc" "$http_code" "$latency"
    else
        FAIL=$((FAIL + 1))
        echo "| ❌ | $desc | $http_code | ${latency}ms |" >> "$REPORT"
        printf "${RED}  ✗${NC} %-50s %s %sms\n" "$desc" "$http_code" "$latency"
    fi
}

check_system() {
    local desc="$1"
    local cmd="$2"
    TOTAL=$((TOTAL + 1))

    if eval "$cmd" > /dev/null 2>&1; then
        PASS=$((PASS + 1))
        echo "| ✅ | $desc | OK | — |" >> "$REPORT"
        printf "${GREEN}  ✓${NC} %-50s OK\n" "$desc"
    else
        FAIL=$((FAIL + 1))
        echo "| ❌ | $desc | FAIL | — |" >> "$REPORT"
        printf "${RED}  ✗${NC} %-50s FAIL\n" "$desc"
    fi
}

echo ""
printf "${BOLD}═══════════════════════════════════════════════════════${NC}\n"
printf "${BOLD}  RootAccess v2 — Rapport Final de Déploiement${NC}\n"
printf "${BOLD}  ${BLUE}$BASE_URL${NC}\n"
printf "${BOLD}═══════════════════════════════════════════════════════${NC}\n"
echo ""

# ── Init report ───────────────────────────────────────────

cat > "$REPORT" << EOF
# Rapport de Déploiement — RootAccess v2

**Date:** $(date '+%Y-%m-%d %H:%M:%S')
**Serveur:** $BASE_URL
**Hostname:** $(hostname 2>/dev/null || echo "N/A")
**IP:** $(curl -s ifconfig.me 2>/dev/null || echo "N/A")

---

## 1. Services Système

| Statut | Service | Détail |
|--------|---------|--------|
EOF

# ══════════════════════════════════════════════════════════
# SECTION 1 : Services système
# ══════════════════════════════════════════════════════════

printf "\n${BLUE}▸ 1. Services Système${NC}\n"

check_system "PostgreSQL actif"         "systemctl is-active postgresql"
check_system "Redis actif"              "systemctl is-active redis-server"
check_system "neuro-api actif"          "systemctl is-active neuro-api"
check_system "neuro-worker actif"       "systemctl is-active neuro-worker"
check_system "Caddy actif"              "systemctl is-active caddy"

echo "" >> "$REPORT"
echo "## 2. Endpoints Publics" >> "$REPORT"
echo "" >> "$REPORT"
echo "| Statut | Endpoint | Code | Latence |" >> "$REPORT"
echo "|--------|----------|------|---------|" >> "$REPORT"

# ══════════════════════════════════════════════════════════
# SECTION 2 : Endpoints publics
# ══════════════════════════════════════════════════════════

printf "\n${BLUE}▸ 2. Endpoints Publics${NC}\n"

check "GET /health"                   "$BASE_URL/health"                   GET "" 200
check "GET /v1/status"               "$BASE_URL/v1/status"               GET "" 200
check "GET /v1/models"               "$BASE_URL/v1/models"               GET "" 200
check "GET /v1/model/info"           "$BASE_URL/v1/model/info"           GET "" 200
check "GET /metrics"                 "$BASE_URL/metrics"                 GET "" 200
check "GET /api-reference"           "$BASE_URL/api-reference"           GET "" 200

echo "" >> "$REPORT"
echo "## 3. Auth" >> "$REPORT"
echo "" >> "$REPORT"
echo "| Statut | Endpoint | Code | Latence |" >> "$REPORT"
echo "|--------|----------|------|---------|" >> "$REPORT"

# ══════════════════════════════════════════════════════════
# SECTION 3 : Auth
# ══════════════════════════════════════════════════════════

printf "\n${BLUE}▸ 3. Authentification${NC}\n"

check "POST /auth/register" \
    "$BASE_URL/auth/register" POST \
    '{"email":"test-'$(date +%s)'@rapport.dev","password":"Test123!","name":"Rapport Test"}' 200

check "POST /auth/login" \
    "$BASE_URL/auth/login" POST \
    '{"email":"admin@rootaccess.dev","password":"admin"}' 200

# ══════════════════════════════════════════════════════════
# SECTION 4 : Dashboard
# ══════════════════════════════════════════════════════════

echo "" >> "$REPORT"
echo "## 4. Dashboard (Auth requis)" >> "$REPORT"
echo "" >> "$REPORT"
echo "| Statut | Endpoint | Code | Latence |" >> "$REPORT"
echo "|--------|----------|------|---------|" >> "$REPORT"

printf "\n${BLUE}▸ 4. Dashboard${NC}\n"

check "GET /auth/me"                  "$BASE_URL/auth/me"                  GET "" 200
check "GET /dashboard/stats"         "$BASE_URL/dashboard/stats"         GET "" 200
check "GET /dashboard/usage"         "$BASE_URL/dashboard/usage"         GET "" 200
check "GET /dashboard/keys"          "$BASE_URL/dashboard/keys"          GET "" 200
check "GET /v1/user/preferences"     "$BASE_URL/v1/user/preferences"     GET "" 200

# ══════════════════════════════════════════════════════════
# SECTION 5 : API Payantes
# ══════════════════════════════════════════════════════════

echo "" >> "$REPORT"
echo "## 5. API Payantes (Billed)" >> "$REPORT"
echo "" >> "$REPORT"
echo "| Statut | Endpoint | Code | Latence |" >> "$REPORT"
echo "|--------|----------|------|---------|" >> "$REPORT"

printf "\n${BLUE}▸ 5. API Payantes${NC}\n"

# Web Intelligence
check "POST /v1/search"              "$BASE_URL/v1/search" POST \
    '{"query":"test query","limit":2}' 200 30

check "POST /v1/scrape"              "$BASE_URL/v1/scrape" POST \
    '{"url":"https://example.com"}' 200 30

check "POST /v1/map"                 "$BASE_URL/v1/map" POST \
    '{"domain_url":"https://example.com","url_limit":10}' 200 30

check "POST /v1/crawl"               "$BASE_URL/v1/crawl" POST \
    '{"url":"https://example.com","depth":1,"max_pages":3}' 200 60

check "POST /v1/batch"               "$BASE_URL/v1/batch" POST \
    '{"urls":["https://example.com"]}' 200 30

check "POST /v1/brand"               "$BASE_URL/v1/brand" POST \
    '{"url":"https://example.com"}' 200 30

check "POST /v1/diff"                "$BASE_URL/v1/diff" POST \
    '{"url":"https://example.com"}' 200 30

check "POST /v1/documents/parse"     "$BASE_URL/v1/documents/parse" POST \
    '{"url":"https://httpbin.org/html"}' 200 30

# LLM / AI
check "POST /v1/answer (fast)"       "$BASE_URL/v1/answer" POST \
    '{"query":"What is AI?","depth":"fast","max_output_tokens":100,"stream":false}' 200 60

check "POST /v1/chat"                "$BASE_URL/v1/chat" POST \
    '{"messages":[{"role":"user","content":"Hello"}],"max_tokens":50,"stream":false}' 200 30

check "POST /v1/translate"           "$BASE_URL/v1/translate" POST \
    '{"text":"Hello","target_lang":"fr"}' 200 30

check "POST /v1/rephrase"            "$BASE_URL/v1/rephrase" POST \
    '{"text":"Test sentence.","style":"formal"}' 200 30

check "POST /v1/embed"               "$BASE_URL/v1/embed" POST \
    '{"input":"test embedding"}' 200 30

check "POST /v1/route/classify"      "$BASE_URL/v1/route/classify" POST \
    '{"query":"search for restaurants"}' 200 15

# Transcript
check "POST /v1/transcript"          "$BASE_URL/v1/transcript" POST \
    '{"url":"https://www.youtube.com/watch?v=dQw4w9WgXcQ"}' 200 60

# Maps
check "POST /v1/maps/search"         "$BASE_URL/v1/maps/search" POST \
    '{"query":"restaurants","location":"Paris","limit":3}' 200 30

# Leads
check "POST /v1/leads/discover"      "$BASE_URL/v1/leads/discover" POST \
    '{"query":"SaaS startup","limit":3}' 200 30

check "POST /v2/leads/discover"      "$BASE_URL/v2/leads/discover" POST \
    '{"query":"SaaS startup","limit":3}' 200 30

# Extract v2
check "POST /v2/extract (json)"      "$BASE_URL/v2/extract" POST \
    '{"url":"https://example.com","mode":"json"}' 200 30

# Monitor
check "POST /v1/monitor"             "$BASE_URL/v1/monitor" POST \
    '{"kind":"search","query":"test","frequency_minutes":60,"webhook_url":"https://webhook.site/x"}' 200 15

check "GET /v1/monitor"              "$BASE_URL/v1/monitor" GET "" 200

# ══════════════════════════════════════════════════════════
# SECTION 6 : Workspaces + Connectors
# ══════════════════════════════════════════════════════════

echo "" >> "$REPORT"
echo "## 6. Workspaces & Connectors" >> "$REPORT"
echo "" >> "$REPORT"
echo "| Statut | Endpoint | Code | Latence |" >> "$REPORT"
echo "|--------|----------|------|---------|" >> "$REPORT"

printf "\n${BLUE}▸ 6. Workspaces & Connectors${NC}\n"

check "POST /v1/workspaces"          "$BASE_URL/v1/workspaces" POST \
    '{"name":"Rapport Workspace"}' 200 15

check "GET /v1/workspaces"           "$BASE_URL/v1/workspaces" GET "" 200

check "POST /v1/connectors"         "$BASE_URL/v1/connectors" POST \
    '{"name":"Rapport Webhook","config":{"kind":"webhook","webhook_url":"https://webhook.site/x"}}' 200 15

check "GET /v1/connectors"          "$BASE_URL/v1/connectors" GET "" 200

# ══════════════════════════════════════════════════════════
# SECTION 7 : Solar
# ══════════════════════════════════════════════════════════

echo "" >> "$REPORT"
echo "## 7. Solar Intelligence" >> "$REPORT"
echo "" >> "$REPORT"
echo "| Statut | Endpoint | Code | Latence |" >> "$REPORT"
echo "|--------|----------|------|---------|" >> "$REPORT"

printf "\n${BLUE}▸ 7. Solar Intelligence${NC}\n"

check "POST /v1/solar/analyze"       "$BASE_URL/v1/solar/analyze" POST \
    '{"latitude":48.8566,"longitude":2.3522,"tilt":30,"azimuth":180,"area":50}' 200 30

check "POST /v1/solar/simulate"     "$BASE_URL/v1/solar/simulate" POST \
    '{"latitude":48.8566,"longitude":2.3522,"tilt":30,"azimuth":180,"area":50,"consumption_kwh":5000}' 200 30

# ══════════════════════════════════════════════════════════
# SECTION 8 : SSE Streaming
# ══════════════════════════════════════════════════════════

echo "" >> "$REPORT"
echo "## 8. SSE Streaming" >> "$REPORT"
echo "" >> "$REPORT"
echo "| Statut | Endpoint | Code | Latence |" >> "$REPORT"
echo "|--------|----------|------|---------|" >> "$REPORT"

printf "\n${BLUE}▸ 8. SSE Streaming${NC}\n"

check "POST /v1/translate/stream"    "$BASE_URL/v1/translate/stream" POST \
    '{"text":"Hello","target_lang":"fr"}' 200 30

check "POST /v1/rephrase/stream"     "$BASE_URL/v1/rephrase/stream" POST \
    '{"text":"Test sentence.","style":"formal"}' 200 30

check "POST /v1/crawl/stream"       "$BASE_URL/v1/crawl/stream" POST \
    '{"url":"https://example.com","depth":1,"max_pages":2}' 200 60

# ══════════════════════════════════════════════════════════
# SECTION 9 : Admin
# ══════════════════════════════════════════════════════════

echo "" >> "$REPORT"
echo "## 9. Admin (si accessible)" >> "$REPORT"
echo "" >> "$REPORT"
echo "| Statut | Endpoint | Code | Latence |" >> "$REPORT"
echo "|--------|----------|------|---------|" >> "$REPORT"

printf "\n${BLUE}▸ 9. Admin${NC}\n"

check "GET /admin/stats"             "$BASE_URL/admin/stats"             GET "" 200
check "GET /admin/users"            "$BASE_URL/admin/users"            GET "" 200
check "GET /admin/orgs"             "$BASE_URL/admin/orgs"             GET "" 200
check "GET /admin/llm/slots"        "$BASE_URL/admin/llm/slots"        GET "" 200
check "GET /admin/apis"             "$BASE_URL/admin/apis"             GET "" 200
check "GET /admin/providers"        "$BASE_URL/admin/providers"        GET "" 200
check "GET /admin/lab/models"       "$BASE_URL/admin/lab/models"       GET "" 200
check "GET /admin/system/diagnostics" "$BASE_URL/admin/system/diagnostics" GET "" 200

# ══════════════════════════════════════════════════════════
# SECTION 10 : Ressources serveur
# ══════════════════════════════════════════════════════════

echo "" >> "$REPORT"
echo "## 10. Ressources Serveur" >> "$REPORT"
echo "" >> "$REPORT"
echo '| Ressource | Valeur |' >> "$REPORT"
echo "|-----------|--------|" >> "$REPORT"

printf "\n${BLUE}▸ 10. Ressources Serveur${NC}\n"

# CPU
CPU_MODEL=$(lscpu 2>/dev/null | grep "Model name" | sed 's/Model name:\s*//' || echo "N/A")
CPU_CORES=$(nproc 2>/dev/null || echo "N/A")
echo "| CPU | $CPU_MODEL ($CPU_CORES cores) |"
echo "| CPU | $CPU_MODEL ($CPU_CORES cores) |" >> "$REPORT"

# RAM
RAM_TOTAL=$(free -h 2>/dev/null | awk '/Mem:/{print $2}' || echo "N/A")
RAM_USED=$(free -h 2>/dev/null | awk '/Mem:/{print $3}' || echo "N/A")
echo "| RAM | $RAM_USED / $RAM_TOTAL |"
echo "| RAM | $RAM_USED / $RAM_TOTAL |" >> "$REPORT"

# Disk
DISK_ROOT=$(df -h / 2>/dev/null | awk 'NR==2{print $3"/"$2" ("$5" used)"}' || echo "N/A")
DISK_PG=$(df -h /var/lib/postgresql/data 2>/dev/null | awk 'NR==2{print $3"/"$2" ("$5" used)"}' || echo "N/A")
echo "| Disk / | $DISK_ROOT |"
echo "| Disk / | $DISK_ROOT |" >> "$REPORT"
echo "| Disk PG | $DISK_PG |"
echo "| Disk PG | $DISK_PG |" >> "$REPORT"

# Uptime
Uptime=$(uptime -p 2>/dev/null || uptime | sed 's/.*up /up /' || echo "N/A")
echo "| Uptime | $Uptime |"
echo "| Uptime | $Uptime |" >> "$REPORT"

# ══════════════════════════════════════════════════════════
# RÉSUMÉ FINAL
# ══════════════════════════════════════════════════════════

RATE=0
if [ "$TOTAL" -gt 0 ]; then
    RATE=$((PASS * 100 / TOTAL))
fi

cat >> "$REPORT" << EOF

---

## Résumé Final

| Métrique | Valeur |
|----------|--------|
| Total tests | $TOTAL |
| Passés | $PASS ✅ |
| Échoués | $FAIL ❌ |
| Taux de réussite | ${RATE}% |

EOF

if [ "$FAIL" -eq 0 ]; then
    cat >> "$REPORT" << 'EOF'
### ✅ DÉPLOIEMENT VALIDÉ

Tous les endpoints testés répondent correctement. Le serveur est prêt pour la production.
EOF
else
    cat >> "$REPORT" << EOF
### ⚠️ DÉPLOIEMENT AVEC ERREURS

$FAIL endpoint(s) ont échoué. Vérifier les détails ci-dessus.
EOF
fi

echo ""
printf "${BOLD}═══════════════════════════════════════════════════════${NC}\n"
printf "${BOLD}  RÉSUMÉ FINAL${NC}\n"
printf "${BOLD}═══════════════════════════════════════════════════════${NC}\n"
echo ""
printf "  Total   : ${BOLD}%d${NC} tests\n" "$TOTAL"
printf "  Passés  : ${GREEN}%d${NC}\n" "$PASS"
printf "  Échoués : ${RED}%d${NC}\n" "$FAIL"
printf "  Taux    : ${BOLD}%d%%${NC}\n" "$RATE"
echo ""
echo "  Rapport : $REPORT"
echo ""

if [ "$FAIL" -gt 0 ]; then
    exit 1
fi
exit 0
