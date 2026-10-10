package io.rootaccess;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;
import java.util.HashMap;

/**
 * RootAccess — Official Java SDK (WIP, v0.1).
 *
 * <pre>{@code
 * var client = new RootAccess("sk-ra-...");
 * var result = client.search(Map.of("query", "hello", "limit", 10));
 * }</pre>
 *
 * Status : 5 endpoints (search/scrape/crawl/answer/embed). Reste 14 à
 * implémenter — voir TypeScript / Python / Rust / Go pour le pattern.
 */
public class RootAccess {
    private static final String DEFAULT_BASE_URL = "https://api.rootaccess.io";
    private static final String USER_AGENT = "rootaccess-java/0.1.0";

    private final String apiKey;
    private final String baseUrl;
    private final HttpClient http;

    public RootAccess(String apiKey) { this(apiKey, DEFAULT_BASE_URL); }

    public RootAccess(String apiKey, String baseUrl) {
        if (apiKey == null || apiKey.isBlank()) throw new IllegalArgumentException("apiKey is required");
        this.apiKey = apiKey;
        this.baseUrl = baseUrl.replaceAll("/$", "");
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    }

    private HttpRequest.Builder request(String path) {
        var builder = HttpRequest.newBuilder(URI.create(baseUrl + path))
            .timeout(Duration.ofSeconds(60))
            .header("Content-Type", "application/json")
            .header("Accept", "application/json")
            .header("User-Agent", USER_AGENT);
        if (apiKey.startsWith("eyJ")) builder.header("Authorization", "Bearer " + apiKey);
        else builder.header("X-API-Key", apiKey);
        return builder;
    }

    private String postJson(String path, Map<String, Object> body) throws Exception {
        var req = request(path).POST(HttpRequest.BodyPublishers.ofString(JsonMini.encode(body))).build();
        var resp = http.send(req, HttpResponse.BodyHandlers.ofString());
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new RootAccessException(resp.statusCode(), resp.body());
        }
        return resp.body();
    }

    public String search(Map<String, Object> req) throws Exception { return postJson("/v1/search", req); }
    public String scrape(Map<String, Object> req) throws Exception { return postJson("/v1/scrape", req); }
    public String crawl(Map<String, Object> req) throws Exception { return postJson("/v1/crawl", req); }
    public String answer(Map<String, Object> req) throws Exception { return postJson("/v1/answer", req); }
    public String embed(Map<String, Object> req) throws Exception { return postJson("/v1/embed", req); }
}
