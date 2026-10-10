using System;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Threading.Tasks;
using System.Text.Json;

namespace RootAccess
{
    /// <summary>RootAccess official .NET SDK (WIP v0.1).</summary>
    public class RootAccessClient
    {
        private const string DefaultBaseUrl = "https://api.rootaccess.io";
        private const string UserAgent = "rootaccess-dotnet/0.1.0";

        private readonly HttpClient _http;
        private readonly string _baseUrl;

        public RootAccessClient(string apiKey, string? baseUrl = null, HttpClient? http = null)
        {
            if (string.IsNullOrWhiteSpace(apiKey)) throw new ArgumentException("apiKey is required", nameof(apiKey));
            _baseUrl = (baseUrl ?? DefaultBaseUrl).TrimEnd('/');
            _http = http ?? new HttpClient { Timeout = TimeSpan.FromSeconds(60) };
            _http.DefaultRequestHeaders.UserAgent.ParseAdd(UserAgent);
            _http.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
            if (apiKey.StartsWith("eyJ"))
                _http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);
            else
                _http.DefaultRequestHeaders.Add("X-API-Key", apiKey);
        }

        private async Task<JsonElement> PostJsonAsync(string path, object body)
        {
            var resp = await _http.PostAsJsonAsync(_baseUrl + path, body);
            if (!resp.IsSuccessStatusCode)
            {
                var txt = await resp.Content.ReadAsStringAsync();
                throw new RootAccessException((int)resp.StatusCode, txt);
            }
            return await resp.Content.ReadFromJsonAsync<JsonElement>();
        }

        public Task<JsonElement> SearchAsync(object req) => PostJsonAsync("/v1/search", req);
        public Task<JsonElement> ScrapeAsync(object req) => PostJsonAsync("/v1/scrape", req);
        public Task<JsonElement> CrawlAsync(object req) => PostJsonAsync("/v1/crawl", req);
        public Task<JsonElement> AnswerAsync(object req) => PostJsonAsync("/v1/answer", req);
        public Task<JsonElement> EmbedAsync(object req) => PostJsonAsync("/v1/embed", req);
    }

    public class RootAccessException : Exception
    {
        public int Status { get; }
        public string Body { get; }
        public RootAccessException(int status, string body) : base($"RootAccess [{status}]: {body}")
        {
            Status = status;
            Body = body;
        }
    }
}
