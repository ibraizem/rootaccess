export const authenticationContent = `
# Authentification

Tous les endpoints authentifiés acceptent **deux types d'identifiants interchangeables** :

1. **\`Authorization: Bearer <JWT>\`** — JSON Web Token à durée courte émis par \`/auth/login\` ou \`/auth/register\`. Idéal pour les dashboards first-party.
2. **\`X-API-Key: <clé>\`** — clé API longue durée créée depuis le [Dashboard](https://rootaccess.io/dashboard). Idéale pour les services backend et les SDKs.

Les deux en-têtes sont acceptés sur les mêmes endpoints — choisissez celui qui convient à votre déploiement.

## Bearer JWT

\`\`\`bash
curl "https://rootaccess.io/v1/search?query=bonjour%20monde&country=fr" \\
  -H "Authorization: Bearer VOTRE_TOKEN_JWT"
\`\`\`

Les JWTs sont émis par l'endpoint \`/auth/login\` avec email + mot de passe. Ils expirent après un TTL configurable (24 h par défaut). Rafraîchissez-les en vous ré-authentifiant.

## X-API-Key

\`\`\`bash
curl "https://rootaccess.io/v1/search?query=bonjour%20monde&country=fr" \\
  -H "X-API-Key: ra_live_xxxxxxxxxxxxxxxx"
\`\`\`

Les clés API peuvent être limitées à certains endpoints, restreintes par IP whitelist, et plafonnées en RPM depuis le Dashboard. Elles n'expirent jamais sauf révocation.

## Méthodes HTTP

La plupart des endpoints facturables utilisent **GET** avec des paramètres en query string (\`/v1/search\`, \`/v1/scrape\`, \`/v1/map\`, \`/v1/answer\`, \`/v1/crawl\`, \`/v1/transcript\`, \`/v1/documents\`). Les endpoints Maps, Route et MCP utilisent **POST** avec un body JSON. Consultez la page de référence de chaque endpoint.

## Sécurité

> N'exposez jamais votre JWT ou clé API dans du code côté client (navigateurs, apps mobiles).
> Toujours router les requêtes via votre propre backend pour que l'identifiant reste côté serveur.

Si vous suspectez une fuite, révoquez immédiatement l'identifiant depuis le Dashboard.
`;
