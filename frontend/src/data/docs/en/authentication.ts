export const authenticationContent = `
# Authentication

All authenticated endpoints accept **two interchangeable credentials**:

1. **\`Authorization: Bearer <JWT>\`** — short-lived JSON Web Token issued by \`/auth/login\` or \`/auth/register\`. Best for first-party dashboards.
2. **\`X-API-Key: <key>\`** — long-lived API key created from the [Dashboard](https://rootaccess.io/dashboard). Best for backend services and SDKs.

Both headers are accepted on the same endpoints — pick whichever fits your deployment.

## Bearer JWT

\`\`\`bash
curl "https://rootaccess.io/v1/search?query=hello%20world&country=us" \\
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
\`\`\`

JWTs are issued by the \`/auth/login\` endpoint with email + password. They expire after a configurable TTL (default 24 h). Refresh them by re-authenticating.

## X-API-Key

\`\`\`bash
curl "https://rootaccess.io/v1/search?query=hello%20world&country=us" \\
  -H "X-API-Key: ra_live_xxxxxxxxxxxxxxxx"
\`\`\`

API keys can be scoped to specific endpoints, IP-whitelisted, and rate-limit-capped from the Dashboard. They never expire unless revoked.

## HTTP methods

Most billable endpoints use **GET** with query parameters (\`/v1/search\`, \`/v1/scrape\`, \`/v1/map\`, \`/v1/answer\`, \`/v1/crawl\`, \`/v1/transcript\`, \`/v1/documents\`). The Maps, Route, and MCP endpoints use **POST** with a JSON body. Always check the per-endpoint reference page.

## Security

> Never expose your JWT or API key in client-side code (browsers, mobile apps).
> Always proxy requests through your own backend so the credential stays server-side.

If you suspect a credential has leaked, revoke it immediately from the Dashboard.
`;
