# rootaccess — Elixir SDK (WIP)

Official Elixir SDK for [RootAccess](https://rootaccess.io). **Status : v0.1, 5 endpoints (PRs welcome).**

Elixir 1.15+. Hex : `{:rootaccess, "~> 0.1"}`.

## Quick start

```elixir
{:ok, client} = RootAccess.new("sk-ra-...")
{:ok, result} = RootAccess.search(client, %{query: "restaurants paris 11", limit: 10})
IO.inspect(result)
```

## Endpoints

5 implémentés : `search/2` `scrape/2` `crawl/2` `answer/2` `embed/2`. Reste 14 — voir SDKs TS/Python/Rust/Go pour le pattern.

## License

MIT.
