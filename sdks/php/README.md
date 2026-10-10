# rootaccess/sdk — PHP SDK (WIP)

Official PHP SDK for [RootAccess](https://rootaccess.io). **Status : v0.1, 5 endpoints (PRs welcome).**

PHP 8.1+. Composer : `composer require rootaccess/sdk`.

## Quick start

```php
use RootAccess\Client;

$client = new Client('sk-ra-...');
$result = $client->search(['query' => 'restaurants paris 11', 'limit' => 10]);
print_r($result);
```

## Endpoints

5 implémentés : `search` `scrape` `crawl` `answer` `embed`. Reste 14 — voir SDKs TS/Python/Rust/Go pour le pattern.

## License

MIT.
