export const sdkRubyContent = `
# SDK Ruby (WIP)

SDK officiel RootAccess pour Ruby 3.0+. Actuellement **5 / 19 endpoints** — couverture complète en cours.

\`\`\`bash
gem install rootaccess
\`\`\`

Source : [github.com/rootaccess/sdk-ruby](https://github.com/rootaccess) — MIT — utilise \`Net::HTTP\` + stdlib JSON (zéro dépendance externe).

## Démarrage rapide

\`\`\`ruby
require 'rootaccess'

client = RootAccess::Client.new('sk-ra-...')
# Les JWT marchent aussi : RootAccess::Client.new('eyJhbGciOi...')

result = client.search(query: 'meilleurs restaurants Paris 11e', limit: 10)
puts result.inspect
\`\`\`

## Détection auth

| Préfixe clé | Header posé |
| :--- | :--- |
| \`sk-ra-...\` (clé API) | \`X-API-Key: <clé>\` |
| \`eyJ...\` (JWT) | \`Authorization: Bearer <jwt>\` |

## Endpoints implémentés

\`\`\`ruby
client.search(query: ..., limit: 10)
client.scrape(url: ...)
client.crawl(url: ..., limit: 50)
client.answer(query: ...)
client.embed(input: [...])
\`\`\`

Toutes renvoient un \`Hash\` (réponse parsée JSON).

## Gestion d'erreurs

\`\`\`ruby
begin
  client.scrape(url: 'https://broken.example')
rescue RootAccess::Error => e
  warn "HTTP #{e.status} : #{e.body}"
end
\`\`\`

## Roadmap vers 19 / 19

Les 14 méthodes restantes (\`map\`, \`transcript\`, \`documents\`, \`maps_search\`, \`maps_reviews\`, \`maps_job\`, \`route\`, \`brand\`, \`diff\`, \`batch\`, \`translate\`, \`rephrase\`, \`monitor_*\`, \`list_models\`) arrivent. PRs bienvenues.

En attendant, voir les SDKs [TypeScript](/docs/sdks/typescript), [Python](/docs/sdks/python), [Rust](/docs/sdks/rust) ou [Go](/docs/sdks/go) pour le pattern complet.

## Rails

Le client est thread-safe — bindez-le comme méthode de classe mémoïsée ou via un initializer :

\`\`\`ruby
# config/initializers/rootaccess.rb
ROOTACCESS = RootAccess::Client.new(ENV.fetch('ROOTACCESS_API_KEY'))
\`\`\`
`;
