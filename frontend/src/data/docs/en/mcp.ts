export const mcpApiContent = `
# MCP API — Model Context Protocol server

RootAccess exposes all 17 billable APIs as **MCP tools** over JSON-RPC 2.0. Connect Claude Desktop, Cursor, Cline, Continue, or any MCP-compatible LLM agent to web search, scraping, maps, document extraction and more — with a single config block.

## What is MCP ?

[Model Context Protocol](https://modelcontextprotocol.io) is an open standard from Anthropic that lets LLM agents discover and invoke external tools via **JSON-RPC 2.0**. Instead of writing custom function-calling glue per API, you plug ONE MCP server and the agent gets all its capabilities.

RootAccess implements protocol version **2024-11-05** with the **Streamable HTTP** transport (single endpoint).

## Single endpoint

\`\`\`
POST /v1/mcp
Content-Type: application/json
Authorization: Bearer <token>     (or X-API-Key: <key>)
\`\`\`

All protocol methods go through this URL with a JSON-RPC 2.0 payload.

## Supported JSON-RPC methods

| Method | Role |
| :--- | :--- |
| \`initialize\` | Initial handshake: returns \`protocolVersion\`, \`capabilities\`, \`serverInfo\` |
| \`tools/list\` | Enumerates the 17 tools with their argument schemas |
| \`tools/call\` | Invokes a tool: \`{ name, arguments }\` |
| \`notifications/initialized\` | Post-initialize notification (no response) |

## Claude Desktop config

Edit \`~/Library/Application Support/Claude/config.json\` (macOS) or \`%APPDATA%\\Claude\\config.json\` (Windows) :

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

Restart Claude — you'll see all 17 RootAccess tools listed in the tools panel.

## Cursor config

In your project, create \`.cursor/mcp.json\` :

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

## The 17 exposed tools

| Tool | Underlying endpoint | Cost |
| :--- | :--- | :--- |
| \`search\` | \`POST /v1/search\` | €0.001 / search |
| \`scrape\` | \`POST /v1/scrape\` | €0.0005 / page |
| \`crawl\` | \`POST /v1/crawl\` | €0.0005 / page (max 50 in MCP) |
| \`map\` | \`POST /v1/map\` | €0.001 / site |
| \`answer\` | \`POST /v1/answer\` | from €0.0025 / call |
| \`transcript\` | \`POST /v1/transcript\` | €0.0015 / video |
| \`documents_parse\` | \`POST /v1/documents/parse\` | €0.002 / document |
| \`maps_search\` | \`POST /v1/maps/search\` | €0.005 / POI |
| \`maps_reviews\` | \`POST /v1/maps/reviews\` | €0.001 / review |
| \`embed\` | \`POST /v1/embed\` | €0.0001 / 1k tokens |
| \`route_classify\` | \`POST /v1/route/classify\` | €0.0001 / call |
| \`brand\` | \`POST /v1/brand\` | €0.003 / call |
| \`diff\` | \`POST /v1/diff\` | €0.004 / diff |
| \`batch\` | \`POST /v1/batch\` | €0.002 / URL success (max 20 in MCP) |
| \`translate\` | \`POST /v1/translate\` | €0.005 / 1k source chars |
| \`rephrase\` | \`POST /v1/rephrase\` | €0.005 / 1k source chars |
| \`leads_extract\` | \`POST /v1/leads/extract\` | €0.02 / extracted contact |

## Raw protocol (advanced)

If you're not using an MCP client, you can invoke tools directly via JSON-RPC :

\`\`\`bash
# 1. Initialize handshake
curl -X POST "https://api.rootaccess.ai/v1/mcp" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}'

# 2. List the 17 tools
curl -X POST "https://api.rootaccess.ai/v1/mcp" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}'

# 3. Invoke a tool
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

## JSON-RPC error codes

| Code | Meaning |
| :--- | :--- |
| \`-32700\` | Parse error — invalid JSON |
| \`-32600\` | Invalid Request — missing \`jsonrpc\` field or ≠ "2.0" |
| \`-32601\` | Method not found |
| \`-32602\` | Invalid params — missing or malformed arguments |
| \`-32603\` | Internal error |
| \`-32000\` | Tool execution error — tool failed (invalid URL, quota exceeded, etc.) |

## Authentication

Same mechanics as the direct APIs: header \`Authorization: Bearer <JWT>\` OR \`X-API-Key: <key>\`. Rate limiting applies (see Rate Limits docs).

## Pricing

**No MCP markup.** Tool calls are billed at the rate of the underlying APIs. Connecting, \`initialize\` and \`tools/list\` are free — you only pay for the \`tools/call\` your agent actually issues.
`;
