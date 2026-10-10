export const sdkElixirContent = `
# SDK Elixir (WIP)

SDK officiel RootAccess pour Elixir 1.15+ (OTP 26+). Actuellement **5 / 19 endpoints** — couverture complète en cours.

\`\`\`elixir
# mix.exs
defp deps do
  [
    {:rootaccess, "~> 0.1"}
  ]
end
\`\`\`

Source : [github.com/rootaccess/sdk-elixir](https://github.com/rootaccess) — MIT — utilise \`:httpc\` de la stdlib OTP + un encoder JSON minimal.

## Démarrage rapide

\`\`\`elixir
client = RootAccess.new("sk-ra-...")
# Les JWT marchent aussi : RootAccess.new("eyJhbGciOi...")

{:ok, result} = RootAccess.search(client, %{
  query: "meilleurs restaurants Paris 11e",
  limit: 10
})

IO.inspect(result)
\`\`\`

## Détection auth

| Préfixe clé | Header posé |
| :--- | :--- |
| \`sk-ra-...\` (clé API) | \`X-API-Key: <clé>\` |
| \`eyJ...\` (JWT) | \`Authorization: Bearer <jwt>\` |

## Endpoints implémentés

\`\`\`elixir
RootAccess.search(client, body)
RootAccess.scrape(client, body)
RootAccess.crawl(client, body)
RootAccess.answer(client, body)
RootAccess.embed(client, body)
\`\`\`

Toutes renvoient \`{:ok, map}\` en succès, \`{:error, %RootAccess.Error{}}\` en cas d'échec.

## Gestion d'erreurs

\`\`\`elixir
case RootAccess.scrape(client, %{url: "https://broken.example"}) do
  {:ok, body}  -> IO.inspect(body)
  {:error, %{status: status, body: body}} ->
    IO.warn("HTTP \#{status} : \#{body}")
end
\`\`\`

## Roadmap vers 19 / 19

Les 14 fonctions restantes (\`map\`, \`transcript\`, \`documents\`, \`maps_search\`, \`maps_reviews\`, \`maps_job\`, \`route\`, \`brand\`, \`diff\`, \`batch\`, \`translate\`, \`rephrase\`, \`monitor_*\`, \`list_models\`) arrivent. PRs bienvenues.

En attendant, voir les SDKs [TypeScript](/docs/sdks/typescript), [Python](/docs/sdks/python), [Rust](/docs/sdks/rust) ou [Go](/docs/sdks/go) pour le pattern complet.

## Phoenix

Le struct client est immutable et safe à partager. Construisez-le dans votre \`Application.start/2\` et accédez-y via \`Application.fetch_env!/2\` :

\`\`\`elixir
defmodule MyApp.Application do
  use Application
  def start(_type, _args) do
    client = RootAccess.new(System.fetch_env!("ROOTACCESS_API_KEY"))
    Application.put_env(:my_app, :rootaccess, client)
    # ...
  end
end
\`\`\`
`;
