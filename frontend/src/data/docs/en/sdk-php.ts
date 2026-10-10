export const sdkPhpContent = `
# PHP SDK (WIP)

Official RootAccess SDK for PHP 8.1+. Currently **5 / 19 endpoints** — full coverage in progress.

\`\`\`bash
composer require rootaccess/sdk
\`\`\`

Source : [github.com/rootaccess/sdk-php](https://github.com/rootaccess) — MIT — uses native \`curl\` (no Guzzle dependency).

## Quick start

\`\`\`php
use RootAccess\\Client;

$client = new Client('sk-ra-...');
// JWTs also work: new Client('eyJhbGciOi...')

$result = $client->search([
    'query' => 'best restaurants paris 11e',
    'limit' => 10,
]);
print_r($result);
\`\`\`

## Auth detection

| Key prefix | Header set |
| :--- | :--- |
| \`sk-ra-...\` (API key) | \`X-API-Key: <key>\` |
| \`eyJ...\` (JWT) | \`Authorization: Bearer <jwt>\` |

## Implemented endpoints

\`\`\`php
$client->search($body);
$client->scrape($body);
$client->crawl($body);
$client->answer($body);
$client->embed($body);
\`\`\`

All return \`array\` (json-decoded response). Strict types ready: \`declare(strict_types=1);\`.

## Error handling

\`\`\`php
try {
    $client->scrape(['url' => 'https://broken.example']);
} catch (RootAccessException $e) {
    echo "HTTP " . $e->getStatus() . ": " . $e->getBody();
}
\`\`\`

## Roadmap to 19 / 19

The remaining 14 methods (\`map\`, \`transcript\`, \`documents\`, \`mapsSearch\`, \`mapsReviews\`, \`mapsJob\`, \`route\`, \`brand\`, \`diff\`, \`batch\`, \`translate\`, \`rephrase\`, \`monitor*\`, \`listModels\`) are coming. PRs welcome.

Until then, see the [TypeScript](/docs/sdks/typescript), [Python](/docs/sdks/python), [Rust](/docs/sdks/rust) or [Go](/docs/sdks/go) SDKs for the full pattern.

## Laravel / Symfony

The client doesn't depend on any framework. Bind it as a singleton in your service container:

\`\`\`php
// Laravel: app/Providers/AppServiceProvider.php
$this->app->singleton(Client::class, fn() => new Client(env('ROOTACCESS_API_KEY')));
\`\`\`
`;
