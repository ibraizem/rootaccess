#!/bin/bash
# ============================================================
# RootAccess v2 — Test Complet des API Payantes
# ============================================================
# Usage:
#   ./deploy/test-api.sh http://localhost          # test local
#   ./deploy/test-api.sh http://IP_SERVEUR         # test distant
#   BASE_URL=http://IP TOKEN=xxx ./deploy/test-api.sh
# ============================================================

set -euo pipefail

BASE_URL="${1:-${BASE_URL:-http://localhost}}"
TOKEN="${TOKEN:-}"
REPORT_DIR="/tmp/ra-test-$(date +%Y%m%d_%H%M%S)"
REPORT_FILE="$REPORT_DIR/rapport.md"
JSON_DIR="$REPORT_DIR/responses"

# Couleurs
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

# Compteurs
PASS=0
FAIL=0
SKIP=0
TOTAL=0
START_TIME=$(date +%s)

# Fichiers
mkdir -p "$REPORT_DIR" "$JSON_DIR"

# ── Helpers ───────────────────────────────────────────────

log_pass() {
    PASS=$((PASS + 1))
    TOTAL=$((TOTAL + 1))
    printf "${GREEN}  ✓ PASS${NC} %s (%sms)\n" "$1" "$2"
    echo "| ✅ PASS | $1 | $2 | $3 |" >> "$REPORT_FILE"
}

log_fail() {
    FAIL=$((FAIL + 1))
    TOTAL=$((TOTAL + 1))
    printf "${RED}  ✗ FAIL${NC} %s — %s (%sms)\n" "$1" "$2" "$3"
    echo "| ❌ FAIL | $1 | $3 | $2 |" >> "$REPORT_FILE"
}

log_skip() {
    SKIP=$((SKIP + 1))
    TOTAL=$((TOTAL + 1))
    printf "${YELLOW}  ⊘ SKIP${NC} %s — %s\n" "$1" "$2"
    echo "| ⏭️ SKIP | $1 | — | $2 |" >> "$REPORT_FILE"
}

api_call() {
    local method="$1"
    local endpoint="$2"
    local data="$3"
    local desc="$4"
    local expect_code="${5:-200}"
    local timeout="${6:-30}"

    local url="${BASE_URL}${endpoint}"
    local start_ms=$(($(date +%s%N) / 1000000))

    local response_file="$JSON_DIR/$(echo "$endpoint" | tr '/' '_' | tr -d ':').json"
    local http_code

    if [ "$method" = "GET" ]; then
        http_code=$(curl -s -o "$response_file" -w "%{http_code}" \
            --max-time "$timeout" \
            -H "Authorization: Bearer $TOKEN" \
            -H "Content-Type: application/json" \
            "$url" 2>/dev/null || echo "000")
    else
        http_code=$(curl -s -o "$response_file" -w "%{http_code}" \
            --max-time "$timeout" \
            -X "$method" \
            -H "Authorization: Bearer $TOKEN" \
            -H "Content-Type: application/json" \
            -d "$data" \
            "$url" 2>/dev/null || echo "000")
    fi

    local end_ms=$(($(date +%s%N) / 1000000))
    local latency=$((end_ms - start_ms))

    if [ "$http_code" = "$expect_code" ]; then
        log_pass "$desc" "$latency" "$http_code"
        return 0
    else
        local body=$(cat "$response_file" 2>/dev/null | head -c 200)
        log_fail "$desc" "HTTP $http_code (expected $expect_code) — $body" "$latency"
        return 1
    fi
}

# ── Init report ───────────────────────────────────────────

cat > "$REPORT_FILE" << 'EOF'
# Rapport de Test — RootAccess v2 API

**Date:** DATEPLACEHOLDER
**Serveur:** URLPLACEHOLDER

## Résultats

| Statut | Endpoint | Latence | Code HTTP |
|--------|----------|---------|-----------|
EOF
sed -i "s|DATEPLACEHOLDER|$(date '+%Y-%m-%d %H:%M:%S')|" "$REPORT_FILE"
sed -i "s|URLPLACEHOLDER|$BASE_URL|" "$REPORT_FILE"

echo ""
printf "${BOLD}═══════════════════════════════════════════════════════${NC}\n"
printf "${BOLD}  RootAccess v2 — Test Complet des API Payantes${NC}\n"
printf "${BOLD}  Serveur: ${CYAN}$BASE_URL${NC}\n"
printf "${BOLD}═══════════════════════════════════════════════════════${NC}\n"
echo ""

# ══════════════════════════════════════════════════════════
# ÉTAPE 0 : Auth — Register + Login
# ══════════════════════════════════════════════════════════

printf "${BLUE}▸ ÉTAPE 0 : Authentification${NC}\n"

if [ -z "$TOKEN" ]; then
    TEST_EMAIL="test-$(date +%s)@rootaccess.dev"
    TEST_PASS="TestPass123!"
    TEST_NAME="Test User"

    # Register
    REG_RESPONSE=$(curl -s -w "\n%{http_code}" --max-time 10 \
        -X POST "${BASE_URL}/auth/register" \
        -H "Content-Type: application/json" \
        -d "{\"email\":\"$TEST_EMAIL\",\"password\":\"$TEST_PASS\",\"name\":\"$TEST_NAME\"}" 2>/dev/null)
    REG_CODE=$(echo "$REG_RESPONSE" | tail -1)
    REG_BODY=$(echo "$REG_RESPONSE" | head -n -1)

    if [ "$REG_CODE" = "200" ] || [ "$REG_CODE" = "201" ]; then
        log_pass "POST /auth/register" "0" "$REG_CODE"
    else
        log_fail "POST /auth/register" "HTTP $REG_CODE" "0"
        echo ""
        printf "${RED}Impossible de créer un compte de test. Vérifie que l'API est accessible.${NC}\n"
        echo ""
        echo "## ERREUR CRITIQUE" >> "$REPORT_FILE"
        echo "Impossible de créer un compte de test (HTTP $REG_CODE)" >> "$REPORT_FILE"
        cat "$REPORT_FILE"
        exit 1
    fi

    # Login
    LOGIN_RESPONSE=$(curl -s -w "\n%{http_code}" --max-time 10 \
        -X POST "${BASE_URL}/auth/login" \
        -H "Content-Type: application/json" \
        -d "{\"email\":\"$TEST_EMAIL\",\"password\":\"$TEST_PASS\"}" 2>/dev/null)
    LOGIN_CODE=$(echo "$LOGIN_RESPONSE" | tail -1)
    LOGIN_BODY=$(echo "$LOGIN_RESPONSE" | head -n -1)

    if [ "$LOGIN_CODE" = "200" ]; then
        TOKEN=$(echo "$LOGIN_BODY" | python3 -c "import sys,json; print(json.load(sys.stdin).get('token',''))" 2>/dev/null || echo "")
        if [ -n "$TOKEN" ]; then
            log_pass "POST /auth/login" "0" "$LOGIN_CODE"
        else
            log_fail "POST /auth/login" "Token non trouvé dans la réponse" "0"
        fi
    else
        log_fail "POST /auth/login" "HTTP $LOGIN_CODE" "0"
    fi
else
    printf "  Token fourni via env TOKEN\n"
fi

if [ -z "$TOKEN" ]; then
    printf "${RED}Token JWT manquant — impossible de continuer les tests payants.${NC}\n"
    exit 1
fi

# ══════════════════════════════════════════════════════════
# ÉTAPE 1 : Health + Status (public)
# ══════════════════════════════════════════════════════════

printf "\n${BLUE}▸ ÉTAPE 1 : Endpoints Publics${NC}\n"

api_call GET  "/health"                   ""            "GET /health"                  200
api_call GET  "/v1/status"               ""            "GET /v1/status"               200
api_call GET  "/v1/models"               ""            "GET /v1/models"               200
api_call GET  "/v1/model/info"           ""            "GET /v1/model/info"           200
api_call GET  "/metrics"                 ""            "GET /metrics"                 200

# ══════════════════════════════════════════════════════════
# ÉTAPE 2 : Dashboard (auth, non-billed)
# ══════════════════════════════════════════════════════════

printf "\n${BLUE}▸ ÉTAPE 2 : Dashboard${NC}\n"

api_call GET  "/auth/me"                  ""            "GET /auth/me"                 200
api_call GET  "/dashboard/stats"         ""            "GET /dashboard/stats"         200
api_call GET  "/dashboard/usage"         ""            "GET /dashboard/usage"         200
api_call GET  "/dashboard/keys"          ""            "GET /dashboard/keys"          200
api_call GET  "/v1/user/preferences"     ""            "GET /v1/user/preferences"     200
api_call GET  "/v1/answers/recent"       ""            "GET /v1/answers/recent"       200
api_call GET  "/v1/byok/keys"            ""            "GET /v1/byok/keys"            200

# ══════════════════════════════════════════════════════════
# ÉTAPE 3 : Web Intelligence APIs (PAYANTES)
# ══════════════════════════════════════════════════════════

printf "\n${BLUE}▸ ÉTAPE 3 : Web Intelligence APIs${NC}\n"

# 3.1 Search
api_call POST "/v1/search" \
    '{"query":"artificial intelligence news 2026","search_type":"general","limit":3}' \
    "POST /v1/search" 200 30

# 3.2 Scrape
api_call POST "/v1/scrape" \
    '{"url":"https://example.com","format":"markdown","main_content_only":true}' \
    "POST /v1/scrape" 200 30

# 3.3 Map
api_call POST "/v1/map" \
    '{"domain_url":"https://example.com","url_limit":50,"timeout":10000}' \
    "POST /v1/map" 200 30

# 3.4 Crawl
api_call POST "/v1/crawl" \
    '{"url":"https://example.com","depth":1,"max_pages":5,"format":"markdown"}' \
    "POST /v1/crawl" 200 60

# 3.5 Batch
api_call POST "/v1/batch" \
    '{"urls":["https://example.com","https://httpbin.org/html"],"format":"markdown"}' \
    "POST /v1/batch" 200 30

# 3.6 Brand
api_call POST "/v1/brand" \
    '{"url":"https://example.com"}' \
    "POST /v1/brand" 200 30

# 3.7 Diff
api_call POST "/v1/diff" \
    '{"url":"https://example.com"}' \
    "POST /v1/diff" 200 30

# 3.8 Documents
api_call POST "/v1/documents/parse" \
    '{"url":"https://httpbin.org/html","format":"markdown"}' \
    "POST /v1/documents/parse" 200 30

# ══════════════════════════════════════════════════════════
# ÉTAPE 4 : LLM / AI APIs (PAYANTES)
# ══════════════════════════════════════════════════════════

printf "\n${BLUE}▸ ÉTAPE 4 : LLM / AI APIs${NC}\n"

# 4.1 Answer (fast)
api_call POST "/v1/answer" \
    '{"query":"What is artificial intelligence?","depth":"fast","max_output_tokens":200,"stream":false}' \
    "POST /v1/answer (fast)" 200 60

# 4.2 Answer (balanced)
api_call POST "/v1/answer" \
    '{"query":"What are the benefits of Rust programming language?","depth":"balanced","max_output_tokens":200,"stream":false}' \
    "POST /v1/answer (balanced)" 200 60

# 4.3 Chat
api_call POST "/v1/chat" \
    '{"messages":[{"role":"user","content":"Hello, what can you do?"}],"max_tokens":100,"stream":false}' \
    "POST /v1/chat" 200 30

# 4.4 Translate
api_call POST "/v1/translate" \
    '{"text":"Hello world","target_lang":"fr"}' \
    "POST /v1/translate" 200 30

# 4.5 Rephrase
api_call POST "/v1/rephrase" \
    '{"text":"The quick brown fox jumps over the lazy dog.","style":"professional"}' \
    "POST /v1/rephrase" 200 30

# 4.6 Embed
api_call POST "/v1/embed" \
    '{"input":"What is machine learning?"}' \
    "POST /v1/embed" 200 30

# 4.7 Route classify (GRATUIT)
api_call POST "/v1/route/classify" \
    '{"query":"I want to search for restaurants in Paris"}' \
    "POST /v1/route/classify" 200 15

# ══════════════════════════════════════════════════════════
# ÉTAPE 5 : Transcript / Audio (PAYANT)
# ══════════════════════════════════════════════════════════

printf "\n${BLUE}▸ ÉTAPE 5 : Transcript / Audio${NC}\n"

# 5.1 Transcript (YouTube)
api_call POST "/v1/transcript" \
    '{"url":"https://www.youtube.com/watch?v=dQw4w9WgXcQ"}' \
    "POST /v1/transcript" 200 60

# ══════════════════════════════════════════════════════════
# ÉTAPE 6 : Google Maps APIs (PAYANT)
# ══════════════════════════════════════════════════════════

printf "\n${BLUE}▸ ÉTAPE 6 : Google Maps APIs${NC}\n"

# 6.1 Maps Search
api_call POST "/v1/maps/search" \
    '{"query":"restaurants","location":"Paris","limit":5}' \
    "POST /v1/maps/search" 200 30

# ══════════════════════════════════════════════════════════
# ÉTAPE 7 : Lead Generation (v1 + v2)
# ══════════════════════════════════════════════════════════

printf "\n${BLUE}▸ ÉTAPE 7 : Lead Generation${NC}\n"

# 7.1 Leads Discover v1 (GRATUIT)
api_call POST "/v1/leads/discover" \
    '{"query":"SaaS startup Paris","limit":3}' \
    "POST /v1/leads/discover (v1)" 200 30

# 7.2 Leads Discover v2 (GRATUIT)
api_call POST "/v2/leads/discover" \
    '{"query":"SaaS startup Paris","limit":3}' \
    "POST /v2/leads/discover (v2)" 200 30

# ══════════════════════════════════════════════════════════
# ÉTAPE 8 : Web Extraction v2 (PAYANT)
# ══════════════════════════════════════════════════════════

printf "\n${BLUE}▸ ÉTAPE 8 : Web Extraction v2${NC}\n"

# 8.1 Extract (json mode)
api_call POST "/v2/extract" \
    '{"url":"https://example.com","mode":"json"}' \
    "POST /v2/extract (json)" 200 30

# 8.2 Extract (summary mode)
api_call POST "/v2/extract" \
    '{"url":"https://example.com","mode":"summary"}' \
    "POST /v2/extract (summary)" 200 30

# ══════════════════════════════════════════════════════════
# ÉTAPE 9 : Monitor (PAYANT)
# ══════════════════════════════════════════════════════════

printf "\n${BLUE}▸ ÉTAPE 9 : Monitor${NC}\n"

# 9.1 Create Monitor
api_call POST "/v1/monitor" \
    '{"kind":"search","query":"AI news","frequency_minutes":60,"webhook_url":"https://webhook.site/test"}' \
    "POST /v1/monitor (create)" 200 15

# 9.2 List Monitors
api_call GET "/v1/monitor" "" "GET /v1/monitor (list)" 200

# ══════════════════════════════════════════════════════════
# ÉTAPE 10 : Workspaces (PAYANT)
# ══════════════════════════════════════════════════════════

printf "\n${BLUE}▸ ÉTAPE 10 : Workspaces${NC}\n"

# 10.1 Create Workspace
WS_RESPONSE=$(curl -s -w "\n%{http_code}" --max-time 15 \
    -X POST "${BASE_URL}/v1/workspaces" \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -d '{"name":"Test Workspace","description":"Automated test workspace"}' 2>/dev/null)
WS_CODE=$(echo "$WS_RESPONSE" | tail -1)
WS_BODY=$(echo "$WS_RESPONSE" | head -n -1)

if [ "$WS_CODE" = "200" ] || [ "$WS_CODE" = "201" ]; then
    WS_ID=$(echo "$WS_BODY" | python3 -c "import sys,json; print(json.load(sys.stdin).get('id',''))" 2>/dev/null || echo "")
    log_pass "POST /v1/workspaces (create)" "0" "$WS_CODE"
else
    WS_ID=""
    log_fail "POST /v1/workspaces (create)" "HTTP $WS_CODE" "0"
fi

# 10.2 List Workspaces
api_call GET "/v1/workspaces" "" "GET /v1/workspaces (list)" 200

# 10.3 Ingest into Workspace
if [ -n "$WS_ID" ]; then
    api_call POST "/v1/workspaces/$WS_ID/ingest" \
        '{"source":"url","url":"https://example.com","title":"Test Document"}' \
        "POST /v1/workspaces/:id/ingest" 200 30
fi

# ══════════════════════════════════════════════════════════
# ÉTAPE 11 : Connectors (PAYANT)
# ══════════════════════════════════════════════════════════

printf "\n${BLUE}▸ ÉTAPE 11 : Connectors${NC}\n"

# 11.1 Create Webhook Connector
CONN_RESPONSE=$(curl -s -w "\n%{http_code}" --max-time 15 \
    -X POST "${BASE_URL}/v1/connectors" \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -d '{"name":"Test Webhook","config":{"kind":"webhook","webhook_url":"https://webhook.site/test"}}' 2>/dev/null)
CONN_CODE=$(echo "$CONN_RESPONSE" | tail -1)

if [ "$CONN_CODE" = "200" ] || [ "$CONN_CODE" = "201" ]; then
    log_pass "POST /v1/connectors (create webhook)" "0" "$CONN_CODE"
else
    log_fail "POST /v1/connectors (create webhook)" "HTTP $CONN_CODE" "0"
fi

# 11.2 List Connectors
api_call GET "/v1/connectors" "" "GET /v1/connectors (list)" 200

# ══════════════════════════════════════════════════════════
# ÉTAPE 12 : Solar Intelligence (PAYANT)
# ══════════════════════════════════════════════════════════

printf "\n${BLUE}▸ ÉTAPE 12 : Solar Intelligence${NC}\n"

# 12.1 Solar Analyze
api_call POST "/v1/solar/analyze" \
    '{"latitude":48.8566,"longitude":2.3522,"tilt":30,"azimuth":180,"area":50}' \
    "POST /v1/solar/analyze" 200 30

# 12.2 Solar Simulate
api_call POST "/v1/solar/simulate" \
    '{"latitude":48.8566,"longitude":2.3522,"tilt":30,"azimuth":180,"area":50,"consumption_kwh":5000}' \
    "POST /v1/solar/simulate" 200 30

# ══════════════════════════════════════════════════════════
# ÉTAPE 13 : Corpus RAG (auth, non-billed directement)
# ══════════════════════════════════════════════════════════

printf "\n${BLUE}▸ ÉTAPE 13 : Corpus RAG${NC}\n"

# 13.1 Create Corpus
CORPUS_RESPONSE=$(curl -s -w "\n%{http_code}" --max-time 15 \
    -X POST "${BASE_URL}/v1/corpus" \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -d '{"name":"Test Corpus","description":"Automated test"}' 2>/dev/null)
CORPUS_CODE=$(echo "$CORPUS_RESPONSE" | tail -1)

if [ "$CORPUS_CODE" = "200" ] || [ "$CORPUS_CODE" = "201" ]; then
    log_pass "POST /v1/corpus (create)" "0" "$CORPUS_CODE"
else
    log_fail "POST /v1/corpus (create)" "HTTP $CORPUS_CODE" "0"
fi

# 13.2 List Corpora
api_call GET "/v1/corpus" "" "GET /v1/corpus (list)" 200

# ══════════════════════════════════════════════════════════
# ÉTAPE 14 : Streaming SSE (vérification)
# ══════════════════════════════════════════════════════════

printf "\n${BLUE}▸ ÉTAPE 14 : Streaming SSE${NC}\n"

# 14.1 Translate Stream
STREAM_RESPONSE=$(curl -s -w "\n%{http_code}" --max-time 30 \
    -X POST "${BASE_URL}/v1/translate/stream" \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -d '{"text":"Hello world, this is a test.","target_lang":"fr"}' 2>/dev/null)
STREAM_CODE=$(echo "$STREAM_RESPONSE" | tail -1)
STREAM_BODY=$(echo "$STREAM_RESPONSE" | head -n -1)

if echo "$STREAM_BODY" | grep -q "data:"; then
    log_pass "POST /v1/translate/stream (SSE)" "0" "$STREAM_CODE"
elif [ "$STREAM_CODE" = "200" ]; then
    log_pass "POST /v1/translate/stream (SSE)" "0" "$STREAM_CODE"
else
    log_fail "POST /v1/translate/stream (SSE)" "HTTP $STREAM_CODE" "0"
fi

# 14.2 Rephrase Stream
api_call POST "/v1/rephrase/stream" \
    '{"text":"The quick brown fox jumps over the lazy dog.","style":"formal"}' \
    "POST /v1/rephrase/stream (SSE)" 200 30

# ══════════════════════════════════════════════════════════
# ÉTAPE 15 : TTS (auth, non-billed)
# ══════════════════════════════════════════════════════════

printf "\n${BLUE}▸ ÉTAPE 15 : TTS${NC}\n"

# 15.1 List Speakers
api_call GET "/v1/tts/speakers" "" "GET /v1/tts/speakers" 200

# 15.2 TTS History
api_call GET "/v1/tts/history" "" "GET /v1/tts/history" 200

# ══════════════════════════════════════════════════════════
# ÉTAPE 16 : Admin (si token admin)
# ══════════════════════════════════════════════════════════

printf "\n${BLUE}▸ ÉTAPE 16 : Admin (si accesible)${NC}\n"

# Tenter les endpoints admin — échouera si pas admin
api_call GET  "/admin/stats"              ""            "GET /admin/stats"              200
api_call GET  "/admin/users"             ""            "GET /admin/users"             200
api_call GET  "/admin/orgs"              ""            "GET /admin/orgs"              200
api_call GET  "/admin/llm/slots"         ""            "GET /admin/llm/slots"         200
api_call GET  "/admin/apis"              ""            "GET /admin/apis"              200
api_call GET  "/admin/providers"         ""            "GET /admin/providers"         200
api_call GET  "/admin/system/diagnostics" ""           "GET /admin/system/diagnostics" 200

# ══════════════════════════════════════════════════════════
# RÉSUMÉ
# ══════════════════════════════════════════════════════════

END_TIME=$(date +%s)
DURATION=$((END_TIME - START_TIME))

echo ""
printf "${BOLD}═══════════════════════════════════════════════════════${NC}\n"
printf "${BOLD}  RÉSULTATS FINAUX${NC}\n"
printf "${BOLD}═══════════════════════════════════════════════════════${NC}\n"
echo ""
printf "  Total tests : ${BOLD}%d${NC}\n" "$TOTAL"
printf "  ${GREEN}Passés      : %d${NC}\n" "$PASS"
printf "  ${RED}Échoués     : %d${NC}\n" "$FAIL"
printf "  ${YELLOW}Ignorés     : %d${NC}\n" "$SKIP"
printf "  Durée       : ${BOLD}%ds${NC}\n" "$DURATION"
echo ""

# Taux de réussite
if [ "$TOTAL" -gt 0 ]; then
    RATE=$((PASS * 100 / TOTAL))
    if [ "$RATE" -ge 90 ]; then
        printf "  ${GREEN}Taux de réussite : %d%% ✓${NC}\n" "$RATE"
    elif [ "$RATE" -ge 70 ]; then
        printf "  ${YELLOW}Taux de réussite : %d%% (partiel)${NC}\n" "$RATE"
    else
        printf "  ${RED}Taux de réussite : %d%% (échec)${NC}\n" "$RATE"
    fi
fi

echo ""

# Finaliser le rapport
cat >> "$REPORT_FILE" << EOF

## Résumé

- **Total:** $TOTAL tests
- **Passés:** $PASS ✅
- **Échoués:** $FAIL ❌
- **Ignorés:** $SKIP ⏭️
- **Durée:** ${DURATION}s
- **Taux de réussite:** $((PASS * 100 / (TOTAL > 0 ? TOTAL : 1)))%

## Détail des erreurs

EOF

if [ "$FAIL" -gt 0 ]; then
    grep "❌ FAIL" "$REPORT_FILE" >> "$REPORT_FILE" 2>/dev/null || true
fi

echo ""
echo "Rapport complet : $REPORT_FILE"
echo "Réponses JSON  : $JSON_DIR/"
echo ""

# Exit code
if [ "$FAIL" -gt 0 ]; then
    exit 1
fi
exit 0
