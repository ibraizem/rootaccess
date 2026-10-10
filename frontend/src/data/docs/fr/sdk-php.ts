export const sdkPhpContent = `
# SDK PHP (WIP)

SDK officiel RootAccess pour PHP 8.1+. Actuellement **5 / 19 endpoints** — couverture complète en cours.

\`\`\`bash
composer require rootaccess/sdk
\`\`\`

Source : [github.com/rootaccess/sdk-php](https://github.com/rootaccess) — MIT — utilise \`curl\` natif (pas de dépendance Guzzle).

## Démarrage rapide

\`\`\`php
use RootAccess\\Client;

$client = new Client('sk-ra-...');
// Les JWT marchent aussi : new Client('eyJhbGciOi...')

$result = $client->search([
    'query' => 'meilleurs restaurants Paris 11e',
    'limit' => 10,
]);
print_r($result);
\`\`\`

## Détection auth

| Préfixe clé | Header posé |
| :--- | :--- |
| \`sk-ra-...\` (clé API) | \`X-API-Key: <clé>\` |
| \`eyJ...\` (JWT) | \`Authorization: Bearer <jwt>\` |

## Endpoints implémentés

\`\`\`php
$client->search($body);
$client->scrape($body);
$client->crawl($body);
$client->answer($body);
$client->embed($body);
\`\`\`

Toutes renvoient \`array\` (réponse json_decode). Compatible strict types : \`declare(strict_types=1);\`.

## Gestion d'erreurs

\`\`\`php
try {
    $client->scrape(['url' => 'https://broken.example']);
} catch (RootAccessException $e) {
    echo "HTTP " . $e->getStatus() . " : " . $e->getBody();
}
\`\`\`

## Roadmap vers 19 / 19

Les 14 méthodes restantes (\`map\`, \`transcript\`, \`documents\`, \`mapsSearch\`, \`mapsReviews\`, \`mapsJob\`, \`route\`, \`brand\`, \`diff\`, \`batch\`, \`translate\`, \`rephrase\`, \`monitor*\`, \`listModels\`) arrivent. PRs bienvenues.

En attendant, voir les SDKs [TypeScript](/docs/sdks/typescript), [Python](/docs/sdks/python), [Rust](/docs/sdks/rust) ou [Go](/docs/sdks/go) pour le pattern complet.

## Laravel / Symfony

Le client ne dépend d'aucun framework. Liez-le en singleton dans votre service container :

\`\`\`php
// Laravel : app/Providers/AppServiceProvider.php
$this->app->singleton(Client::class, fn() => new Client(env('ROOTACCESS_API_KEY')));
\`\`\`
`;
