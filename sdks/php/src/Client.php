<?php
declare(strict_types=1);

namespace RootAccess;

/**
 * RootAccess — Official PHP SDK (WIP v0.1).
 *
 * 5 endpoints implémentés : search/scrape/crawl/answer/embed.
 * Voir TS/Python/Rust/Go pour le pattern complet (14 restants).
 */
class Client
{
    private const DEFAULT_BASE_URL = 'https://api.rootaccess.io';
    private const USER_AGENT = 'rootaccess-php/0.1.0';

    private string $apiKey;
    private string $baseUrl;
    private int $timeoutSec;

    public function __construct(string $apiKey, string $baseUrl = self::DEFAULT_BASE_URL, int $timeoutSec = 60)
    {
        if ($apiKey === '') {
            throw new \InvalidArgumentException('apiKey is required');
        }
        $this->apiKey = $apiKey;
        $this->baseUrl = rtrim($baseUrl, '/');
        $this->timeoutSec = $timeoutSec;
    }

    private function postJson(string $path, array $body): array
    {
        $headers = [
            'Content-Type: application/json',
            'Accept: application/json',
            'User-Agent: ' . self::USER_AGENT,
        ];
        if (str_starts_with($this->apiKey, 'eyJ')) {
            $headers[] = 'Authorization: Bearer ' . $this->apiKey;
        } else {
            $headers[] = 'X-API-Key: ' . $this->apiKey;
        }

        $ch = curl_init($this->baseUrl . $path);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => $this->timeoutSec,
        ]);
        $raw = curl_exec($ch);
        $status = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $err = curl_error($ch);
        curl_close($ch);

        if ($raw === false) {
            throw new RootAccessException(0, "curl error: $err");
        }
        if ($status < 200 || $status >= 300) {
            throw new RootAccessException((int)$status, (string)$raw);
        }
        $decoded = json_decode((string)$raw, true);
        if (!is_array($decoded)) {
            throw new RootAccessException((int)$status, "Invalid JSON response: " . substr((string)$raw, 0, 200));
        }
        return $decoded;
    }

    public function search(array $req): array  { return $this->postJson('/v1/search', $req); }
    public function scrape(array $req): array  { return $this->postJson('/v1/scrape', $req); }
    public function crawl(array $req): array   { return $this->postJson('/v1/crawl', $req); }
    public function answer(array $req): array  { return $this->postJson('/v1/answer', $req); }
    public function embed(array $req): array   { return $this->postJson('/v1/embed', $req); }
}

class RootAccessException extends \RuntimeException
{
    public function __construct(public readonly int $status, public readonly string $body)
    {
        parent::__construct("RootAccess [$status]: $body");
    }
}
