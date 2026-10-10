export const sdkRubyContent = `
# Ruby SDK (WIP)

Official RootAccess SDK for Ruby 3.0+. Currently **5 / 19 endpoints** — full coverage in progress.

\`\`\`bash
gem install rootaccess
\`\`\`

Source : [github.com/rootaccess/sdk-ruby](https://github.com/rootaccess) — MIT — uses \`Net::HTTP\` + JSON stdlib (zero external deps).

## Quick start

\`\`\`ruby
require 'rootaccess'

client = RootAccess::Client.new('sk-ra-...')
# JWTs also work: RootAccess::Client.new('eyJhbGciOi...')

result = client.search(query: 'best restaurants paris 11e', limit: 10)
puts result.inspect
\`\`\`

## Auth detection

| Key prefix | Header set |
| :--- | :--- |
| \`sk-ra-...\` (API key) | \`X-API-Key: <key>\` |
| \`eyJ...\` (JWT) | \`Authorization: Bearer <jwt>\` |

## Implemented endpoints

\`\`\`ruby
client.search(query: ..., limit: 10)
client.scrape(url: ...)
client.crawl(url: ..., limit: 50)
client.answer(query: ...)
client.embed(input: [...])
\`\`\`

All return \`Hash\` (json-parsed response).

## Error handling

\`\`\`ruby
begin
  client.scrape(url: 'https://broken.example')
rescue RootAccess::Error => e
  warn "HTTP #{e.status}: #{e.body}"
end
\`\`\`

## Roadmap to 19 / 19

The remaining 14 methods (\`map\`, \`transcript\`, \`documents\`, \`maps_search\`, \`maps_reviews\`, \`maps_job\`, \`route\`, \`brand\`, \`diff\`, \`batch\`, \`translate\`, \`rephrase\`, \`monitor_*\`, \`list_models\`) are coming. PRs welcome.

Until then, see the [TypeScript](/docs/sdks/typescript), [Python](/docs/sdks/python), [Rust](/docs/sdks/rust) or [Go](/docs/sdks/go) SDKs for the full pattern.

## Rails

The client is thread-safe — bind it as a memoized class method or initializer:

\`\`\`ruby
# config/initializers/rootaccess.rb
ROOTACCESS = RootAccess::Client.new(ENV.fetch('ROOTACCESS_API_KEY'))
\`\`\`
`;
