# rootaccess — Ruby SDK (WIP)

Official Ruby SDK for [RootAccess](https://rootaccess.io). **Status : v0.1, 5 endpoints (PRs welcome).**

Ruby 3.0+. RubyGems : `gem install rootaccess`.

## Quick start

```ruby
require 'rootaccess'

client = RootAccess::Client.new('sk-ra-...')
result = client.search(query: 'restaurants paris 11', limit: 10)
puts result.inspect
```

## Endpoints

5 implémentés : `search` `scrape` `crawl` `answer` `embed`. Reste 14 — voir SDKs TS/Python/Rust/Go pour le pattern.

## License

MIT.
