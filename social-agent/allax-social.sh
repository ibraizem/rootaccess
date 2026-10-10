#!/usr/bin/env bash
# Allax Social CLI — publication multi-plateforme pour le CRM Allax
# Usage: allax-social <command> [args...]
# Requiert : CRM backend sur ALLAX_API_URL (défaut: http://localhost:3001) + cookie session

set -euo pipefail

ALLAX_API_URL="${ALLAX_API_URL:-http://localhost:3001}"
ALLAX_API_KEY="${ALLAX_API_KEY:-}"
ALLAX_SOCIAL_PREFIX="${ALLAX_API_URL}/api/social"
CURL_OPTS=(-sS)

# Auth via cookie ou API key
if [ -n "$ALLAX_API_KEY" ]; then
  CURL_OPTS+=(-H "Authorization: Bearer ${ALLAX_API_KEY}")
fi
if [ -f "${HOME}/.allax/cookie.txt" ]; then
  CURL_OPTS+=(-b "${HOME}/.allax/cookie.txt")
fi

cmd_help() {
  cat <<EOF
Allax Social CLI — Publication multi-plateforme et analytics

Usage:
  allax-social integrations:list                            Lister les comptes connectés
  allax-social integrations:social <provider>               URL d'auth OAuth pour un provider

  allax-social posts:list [--page N] [--limit N]            Lister les posts
  allax-social posts:create -c "<content>" -s "<date>" -i "<id>" [-t draft] [-m "<url>"]
                                                            Créer un post
  allax-social posts:delete <id>                            Supprimer un post
  allax-social posts:publish <id>                           Publier un post

  allax-social analytics                                    Résumé analytics
  allax-social analytics:platform <id> [-d 30]              Analytics par plateforme
  allax-social analytics:best-time                          Meilleur créneau de publication

  allax-social upload <file>                                Uploader un média

  allax-social help                                         Cette aide

Exemples:
  allax-social integrations:list
  allax-social posts:create -c "Bonjour le monde !" -s "2026-06-10T09:00:00Z" -i "integ-123"
  allax-social upload image.jpg
EOF
}

api_get() { curl "${CURL_OPTS[@]}" "${ALLAX_SOCIAL_PREFIX}$1"; }
api_post() { curl "${CURL_OPTS[@]}" -X POST -H "Content-Type: application/json" -d "$2" "${ALLAX_SOCIAL_PREFIX}$1"; }
api_post_form() { curl "${CURL_OPTS[@]}" -X POST -F "file=@$2" "${ALLAX_SOCIAL_PREFIX}$1"; }
api_delete() { curl "${CURL_OPTS[@]}" -X DELETE "${ALLAX_SOCIAL_PREFIX}$1"; }

case "${1:-help}" in
  integrations:list)
    api_get "/integrations/list"
    ;;
  integrations:social)
    [ -n "${2:-}" ] || { echo "Usage: allax-social integrations:social <provider>"; exit 1; }
    api_get "/integrations/social/$2"
    ;;
  posts:list)
    api_get "/posts"
    ;;
  posts:create)
    shift
    content=""; date=""; integrations=""; type="schedule"; media=""
    while getopts "c:s:i:t:m:" opt; do
      case $opt in
        c) content="$OPTARG" ;;
        s) date="$OPTARG" ;;
        i) integrations="$OPTARG" ;;
        t) type="$OPTARG" ;;
        m) media="$OPTARG" ;;
      esac
    done
    [ -n "$content" ] && [ -n "$date" ] && [ -n "$integrations" ] || {
      echo "Usage: allax-social posts:create -c \"<content>\" -s \"<date>\" -i \"<integration-id>\" [-t draft] [-m \"<media-url>\"]"
      exit 1
    }
    IFS=',' read -ra ids <<< "$integrations"
    posts_json=$(printf '[{"integration":{"id":"%s"},"value":[{"content":"%s","image":[%s]}],"settings":{}}],"tags":[{"value":"allax-social","label":"Allax Social"}]' \
      "${ids[0]}" "$content" \
      "$( [ -n "$media" ] && echo "\"$media\"" || echo '' )")
    api_post "/posts" "$(cat <<JSON
{"type":"$type","shortLink":false,"date":"$date","posts":[{"integration":{"id":"${ids[0]}"},"value":[{"content":"$(echo "$content" | sed 's/"/\\"/g')","image":[${media:+\"$media\"}]}]}]}
JSON
)"
    ;;
  posts:delete)
    [ -n "${2:-}" ] || { echo "Usage: allax-social posts:delete <id>"; exit 1; }
    api_delete "/posts/$2"
    ;;
  posts:publish)
    [ -n "${2:-}" ] || { echo "Usage: allax-social posts:publish <id>"; exit 1; }
    api_post "/posts/$2/publish" "{}"
    ;;
  analytics)
    api_get "/analytics"
    ;;
  analytics:platform)
    [ -n "${2:-}" ] || { echo "Usage: allax-social analytics:platform <id> [-d 30]"; exit 1; }
    days="${3:-7}"
    api_get "/analytics/$2?days=$days"
    ;;
  analytics:best-time)
    api_get "/analytics/best-time"
    ;;
  upload)
    [ -n "${2:-}" ] || { echo "Usage: allax-social upload <file>"; exit 1; }
    [ -f "$2" ] || { echo "Fichier introuvable: $2"; exit 1; }
    api_post_form "/media/upload-simple" "$2"
    ;;
  help|*)
    cmd_help
    ;;
esac
