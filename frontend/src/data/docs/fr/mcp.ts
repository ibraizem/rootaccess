export const mcpApiContent = `
# MCP API — Serveur Model Context Protocol

RootAccess expose ses 17 APIs facturables comme **tools MCP** via JSON-RPC 2.0. Connecte Claude Desktop, Cursor, Cline, Continue, ou tout agent LLM compatible MCP, à web search, scraping, maps, document extraction et plus — avec un seul bloc de config.

## C'est quoi MCP ?

[Model Context Protocol](https://modelcontextprotocol.io) est un standard ouvert d'Anthropic qui permet aux agents LLM de découvrir et invoquer des tools externes via **JSON-RPC 2.0**. Au lieu d'écrire du glue function-calling custom par API, tu plugges UN serveur MCP et l'agent récupère toutes ses capacités.

RootAccess implémente la version **2024-11-05** du protocole, transport **Streamable HTTP** (single endpoint).

## Endpoint unique

\`\`\`
POST /v1/mcp
Content-Type: application/json
Authorization: Bearer <token>     (ou X-API-Key: <clé>)
\`\`\`

Toutes les méthodes du protocole passent par cette URL avec un payload JSON-RPC 2.0.

## Méthodes JSON-RPC supportées

| Méthode | Rôle |
| :--- | :--- |
| \`initialize\` | Handshake initial : retourne \`protocolVersion\`, \`capabilities\`, \`serverInfo\` |
| \`tools/list\` | Énumère les 17 tools avec leur schéma d'arguments |
| \`tools/call\` | Invoque un tool : \`{ name, arguments }\` |
| \`notifications/initialized\` | Notification post-initialize (no-response) |

## Config Claude Desktop

Édite \`~/Library/Application Support/Claude/config.json\` (macOS) ou \`%APPDATA%\\Claude\\config.json\` (Windows) :

\`\`\`json
{
  "mcpServers": {
    "rootaccess": {
      "url": "https://api.rootaccess.ai/v1/mcp",
      "transport": "streamable-http",
      "headers": { "Authorization": "Bearer $ROOTACCESS_TOKEN" }
    }
  }
}
\`\`\`

Redémarre Claude — tu verras les 17 tools RootAccess listés dans le panel tools.

## Config Cursor

Dans ton projet, crée \`.cursor/mcp.json\` :

\`\`\`json
{
  "mcpServers": {
    "rootaccess": {
      "url": "https://api.rootaccess.ai/v1/mcp",
      "transport": "streamable-http",
      "headers": { "Authorization": "Bearer $ROOTACCESS_TOKEN" }
    }
  }
}
\`\`\`

## Les 17 tools exposés

| Tool | Endpoint sous-jacent | Tarif |
| :--- | :--- | :--- |
| \`search\` | \`POST /v1/search\` | 0,001 € / recherche |
| \`scrape\` | \`POST /v1/scrape\` | 0,0005 € / page |
| \`crawl\` | \`POST /v1/crawl\` | 0,0005 € / page (max 50 en MCP) |
| \`map\` | \`POST /v1/map\` | 0,001 € / site |
| \`answer\` | \`POST /v1/answer\` | dès 0,0025 € / appel |
| \`transcript\` | \`POST /v1/transcript\` | 0,0015 € / vidéo |
| \`documents_parse\` | \`POST /v1/documents/parse\` | 0,002 € / document |
| \`maps_search\` | \`POST /v1/maps/search\` | 0,005 € / POI |
| \`maps_reviews\` | \`POST /v1/maps/reviews\` | 0,001 € / review |
| \`embed\` | \`POST /v1/embed\` | 0,0001 € / 1k tokens |
| \`route_classify\` | \`POST /v1/route/classify\` | 0,0001 € / appel |
| \`brand\` | \`POST /v1/brand\` | 0,003 € / appel |
| \`diff\` | \`POST /v1/diff\` | 0,004 € / diff |
| \`batch\` | \`POST /v1/batch\` | 0,002 € / URL en succès (max 20 en MCP) |
| \`translate\` | \`POST /v1/translate\` | 0,005 € / 1k chars source |
| \`rephrase\` | \`POST /v1/rephrase\` | 0,005 € / 1k chars source |
| \`leads_extract\` | \`POST /v1/leads/extract\` | 0,02 € / contact extrait |

## Protocole brut (avancé)

Si tu n'utilises pas de client MCP, tu peux invoquer les tools directement via JSON-RPC :

\`\`\`bash
# 1. Handshake initialize
curl -X POST "https://api.rootaccess.ai/v1/mcp" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}'

# 2. Lister les 17 tools
curl -X POST "https://api.rootaccess.ai/v1/mcp" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}'

# 3. Invoquer un tool
curl -X POST "https://api.rootaccess.ai/v1/mcp" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "jsonrpc": "2.0",
    "id": 3,
    "method": "tools/call",
    "params": {
      "name": "maps_search",
      "arguments": { "query": "boulangerie paris 11", "limit": 10 }
    }
  }'
\`\`\`

## Codes d'erreur JSON-RPC

| Code | Signification |
| :--- | :--- |
| \`-32700\` | Parse error — JSON invalide |
| \`-32600\` | Invalid Request — champ \`jsonrpc\` absent ou ≠ "2.0" |
| \`-32601\` | Method not found — méthode inconnue |
| \`-32602\` | Invalid params — arguments manquants ou mal formés |
| \`-32603\` | Internal error |
| \`-32000\` | Tool execution error — le tool a échoué (URL invalide, quota dépassé, etc.) |

## Authentification

Mêmes mécaniques que les APIs directes : header \`Authorization: Bearer <JWT>\` OU \`X-API-Key: <clé>\`. Le rate-limit s'applique également (cf. doc Rate Limits).

## Tarification

**Aucun markup MCP.** Les appels tool sont facturés au tarif des APIs sous-jacentes. La connexion MCP, \`initialize\` et \`tools/list\` sont gratuits — tu paies uniquement les \`tools/call\` que ton agent émet vraiment.
`;
