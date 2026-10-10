#!/bin/bash
# ============================================================
# RootAccess v2 — Test post-déploiement
# ============================================================
# Exécuter sur le serveur après le déploiement
#   chmod +x deploy/test-deployment.sh && ./deploy/test-deployment.sh
# ============================================================

set -euo pipefail

BASE_URL="${1:-http://localhost}"
API_URL="${BASE_URL}"
PASS=0
FAIL=0
TOTAL=0

green() { printf "\033[32m%s\033[0m\n" "$1"; }
red()   { printf "\033[31m%s\033[0m\n" "$1"; }
bold()  { printf "\033[1m%s\033[0m\n" "$1"; }

test_endpoint() {
    local desc="$1"
    local url="$2"
    local expected_code="${3:-200}"
    TOTAL=$((TOTAL + 1))

    CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "$url" 2>/dev/null || echo "000")
    if [ "$CODE" = "$expected_code" ]; then
        green "  ✓ $desc ($CODE)"
        PASS=$((PASS + 1))
    else
        red "  ✗ $desc (got $CODE, expected $expected_code)"
        FAIL=$((FAIL + 1))
    fi
}

test_api_json() {
    local desc="$1"
    local url="$2"
    local expected_code="${3:-200}"
    TOTAL=$((TOTAL + 1))

    RESPONSE=$(curl -s -w "\n%{http_code}" --max-time 15 "$url" 2>/dev/null || echo -e "\n000")
    CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$CODE" = "$expected_code" ] && echo "$BODY" | python3 -m json.tool > /dev/null 2>&1; then
        green "  ✓ $desc ($CODE, JSON valid)"
        PASS=$((PASS + 1))
    elif [ "$CODE" = "$expected_code" ]; then
        green "  ✓ $desc ($CODE)"
        PASS=$((PASS + 1))
    else
        red "  ✗ $desc (got $CODE, expected $expected_code)"
        FAIL=$((FAIL + 1))
    fi
}

echo ""
bold "═══════════════════════════════════════════════"
bold "  RootAccess v2 — Tests de déploiement"
bold "═══════════════════════════════════════════════"
echo ""

# ── Services système ─────────────────────────────────────
bold "▸ Services système"
for svc in postgresql redis-server neuro-api neuro-worker caddy; do
    TOTAL=$((TOTAL + 1))
    if systemctl is-active --quiet "$svc" 2>/dev/null; then
        green "  ✓ $svc actif"
        PASS=$((PASS + 1))
    else
        red "  ✗ $svc inactif"
        FAIL=$((FAIL + 1))
    fi
done
echo ""

# ── Pages publiques ──────────────────────────────────────
bold "▸ Pages publiques (frontend SPA)"
test_endpoint "Landing page"      "$BASE_URL/"                200
test_endpoint "Login page"        "$BASE_URL/login"           200
test_endpoint "Signup page"       "$BASE_URL/signup"          200
test_endpoint "Pricing page"      "$BASE_URL/pricing"         200
test_endpoint "Docs page"         "$BASE_URL/docs"            200
test_endpoint "Company page"      "$BASE_URL/company"         200
test_endpoint "Benchmarks page"   "$BASE_URL/benchmarks"      200
test_endpoint "Status page"       "$BASE_URL/status"          200
echo ""

# ── Pages produits ───────────────────────────────────────
bold "▸ Pages produits"
for product in websearch scraper answer crawler map maps transcript documents translate rephrase route embed brand diff batch monitor mcp corpus connectors; do
    test_endpoint "Product: $product" "$BASE_URL/product/$product" 200
done
echo ""

# ── API endpoints ────────────────────────────────────────
bold "▸ API Backend (neuro-api)"
test_endpoint "Health check"      "$API_URL/health"           200
test_api_json "Metrics"           "$API_URL/metrics"          200
echo ""

# ── Base de données ──────────────────────────────────────
bold "▸ Base de données"
TOTAL=$((TOTAL + 1))
if PGPASSWORD="${DB_PASSWORD:-}" psql -U neuro -h localhost -d neuro_db -c "SELECT 1;" > /dev/null 2>&1; then
    green "  ✓ PostgreSQL connecté (neuro_db)"
    PASS=$((PASS + 1))
else
    red "  ✗ PostgreSQL non accessible"
    FAIL=$((FAIL + 1))
fi

TOTAL=$((TOTAL + 1))
if redis-cli ping > /dev/null 2>&1; then
    green "  ✓ Redis accessible"
    PASS=$((PASS + 1))
else
    red "  ✗ Redis non accessible"
    FAIL=$((FAIL + 1))
fi
echo ""

# ── Modèles LLM ─────────────────────────────────────────
bold "▸ Modèles LLM"
MODEL_DIR="/home/deploy/rootaccess/models"
for model in LFM2.5-230M-F16.gguf LFM2.5-1.2B-Instruct-Q4_K_M.gguf LFM2-1.2B-RAG-Q5_K_M.gguf LFM2.5-8B-A1B-Q4_K_M.gguf LFM2-ColBERT-350M-Q8_0.gguf LFM2-350M-Extract-Q8_0.gguf LFM2-2.6B-Transcript-Q4_K_M.gguf LFM2.5-350M-Q8_0.gguf; do
    TOTAL=$((TOTAL + 1))
    if [ -f "$MODEL_DIR/$model" ]; then
        SIZE=$(du -h "$MODEL_DIR/$model" | cut -f1)
        green "  ✓ $model ($SIZE)"
        PASS=$((PASS + 1))
    else
        red "  ✗ $model manquant"
        FAIL=$((FAIL + 1))
    fi
done
echo ""

# ── Ports ────────────────────────────────────────────────
bold "▸ Ports"
for port in 80 3000 5432 6379; do
    TOTAL=$((TOTAL + 1))
    if ss -tlnp | grep -q ":$port "; then
        green "  ✓ Port $port ouvert"
        PASS=$((PASS + 1))
    else
        red "  ✗ Port $port fermé"
        FAIL=$((FAIL + 1))
    fi
done
echo ""

# ── Résumé ───────────────────────────────────────────────
bold "═══════════════════════════════════════════════"
if [ "$FAIL" -eq 0 ]; then
    green "  RÉSULTAT : $PASS/$TOTAL tests passés ✓"
else
    red "  RÉSULTAT : $PASS/$TOTAL passés, $FAIL échoués"
fi
bold "═══════════════════════════════════════════════"
echo ""
