export const sdkElixirContent = `
# Elixir SDK (WIP)

Official RootAccess SDK for Elixir 1.15+ (OTP 26+). Currently **5 / 19 endpoints** — full coverage in progress.

\`\`\`elixir
# mix.exs
defp deps do
  [
    {:rootaccess, "~> 0.1"}
  ]
end
\`\`\`

Source : [github.com/rootaccess/sdk-elixir](https://github.com/rootaccess) — MIT — uses \`:httpc\` from OTP stdlib + a minimal JSON encoder.

## Quick start

\`\`\`elixir
client = RootAccess.new("sk-ra-...")
# JWTs also work: RootAccess.new("eyJhbGciOi...")

{:ok, result} = RootAccess.search(client, %{
  query: "best restaurants paris 11e",
  limit: 10
})

IO.inspect(result)
\`\`\`

## Auth detection

| Key prefix | Header set |
| :--- | :--- |
| \`sk-ra-...\` (API key) | \`X-API-Key: <key>\` |
| \`eyJ...\` (JWT) | \`Authorization: Bearer <jwt>\` |

## Implemented endpoints

\`\`\`elixir
RootAccess.search(client, body)
RootAccess.scrape(client, body)
RootAccess.crawl(client, body)
RootAccess.answer(client, body)
RootAccess.embed(client, body)
\`\`\`

All return \`{:ok, map}\` on success, \`{:error, %RootAccess.Error{}}\` on failure.

## Error handling

\`\`\`elixir
case RootAccess.scrape(client, %{url: "https://broken.example"}) do
  {:ok, body}  -> IO.inspect(body)
  {:error, %{status: status, body: body}} ->
    IO.warn("HTTP \#{status}: \#{body}")
end
\`\`\`

## Roadmap to 19 / 19

The remaining 14 functions (\`map\`, \`transcript\`, \`documents\`, \`maps_search\`, \`maps_reviews\`, \`maps_job\`, \`route\`, \`brand\`, \`diff\`, \`batch\`, \`translate\`, \`rephrase\`, \`monitor_*\`, \`list_models\`) are coming. PRs welcome.

Until then, see the [TypeScript](/docs/sdks/typescript), [Python](/docs/sdks/python), [Rust](/docs/sdks/rust) or [Go](/docs/sdks/go) SDKs for the full pattern.

## Phoenix

The client struct is immutable and safe to share. Build it in your \`Application.start/2\` and reach it via \`Application.fetch_env!/2\`:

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
