// Package rootaccess — Official Go SDK for RootAccess.
//
// Quick start:
//
//	import "github.com/rootaccess/sdk-go"
//
//	client := rootaccess.New("sk-ra-...")
//	res, err := client.Search(ctx, rootaccess.SearchRequest{Query: "restaurants paris 11", Limit: 10})
//
// Streaming via channels :
//
//	events, errs := client.CrawlStream(ctx, rootaccess.CrawlRequest{URL: "https://example.com", MaxPages: 50})
//	for ev := range events {
//	    fmt.Println(ev.Event, ev.Data)
//	}
package rootaccess

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const (
	defaultBaseURL = "https://api.rootaccess.io"
	defaultTimeout = 60 * time.Second
	userAgent      = "rootaccess-go/0.1.0"
)

// Error returned by RootAccess API on non-2xx responses.
type Error struct {
	Status  int             `json:"status"`
	Code    string          `json:"code"`
	Message string          `json:"message"`
	Details json.RawMessage `json:"details,omitempty"`
}

func (e *Error) Error() string {
	return fmt.Sprintf("rootaccess: [%d] %s: %s", e.Status, e.Code, e.Message)
}

// SseEvent — un event parsé du stream SSE.
type SseEvent struct {
	Event string          `json:"event"`
	Data  json.RawMessage `json:"data"`
}

// Client — RootAccess HTTP client. Thread-safe.
type Client struct {
	apiKey  string
	baseURL string
	http    *http.Client
}

// Option configures a Client.
type Option func(*Client)

// WithBaseURL overrides the API base URL.
func WithBaseURL(u string) Option { return func(c *Client) { c.baseURL = strings.TrimRight(u, "/") } }

// WithHTTPClient overrides the underlying *http.Client (for proxies/tests).
func WithHTTPClient(h *http.Client) Option { return func(c *Client) { c.http = h } }

// WithTimeout overrides the per-request timeout.
func WithTimeout(d time.Duration) Option {
	return func(c *Client) {
		c.http.Timeout = d
	}
}

// New crée un client avec une clé API (sk-ra-...) ou un JWT (eyJ...).
// Detection automatique du header : X-API-Key vs Authorization: Bearer.
func New(apiKey string, opts ...Option) *Client {
	c := &Client{
		apiKey:  apiKey,
		baseURL: defaultBaseURL,
		http:    &http.Client{Timeout: defaultTimeout},
	}
	for _, opt := range opts {
		opt(c)
	}
	return c
}

func (c *Client) headers() http.Header {
	h := http.Header{}
	h.Set("Content-Type", "application/json")
	h.Set("Accept", "application/json")
	h.Set("User-Agent", userAgent)
	if strings.HasPrefix(c.apiKey, "eyJ") {
		h.Set("Authorization", "Bearer "+c.apiKey)
	} else {
		h.Set("X-API-Key", c.apiKey)
	}
	return h
}

func (c *Client) do(ctx context.Context, method, path string, body any) (*http.Response, error) {
	var reader io.Reader
	if body != nil {
		buf, err := json.Marshal(body)
		if err != nil {
			return nil, fmt.Errorf("marshal request: %w", err)
		}
		reader = bytes.NewReader(buf)
	}
	u, _ := url.JoinPath(c.baseURL, path)
	req, err := http.NewRequestWithContext(ctx, method, u, reader)
	if err != nil {
		return nil, err
	}
	req.Header = c.headers()
	resp, err := c.http.Do(req)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		defer resp.Body.Close()
		raw, _ := io.ReadAll(resp.Body)
		apiErr := &Error{Status: resp.StatusCode, Code: fmt.Sprintf("%d", resp.StatusCode), Message: strings.TrimSpace(string(raw))}
		var parsed struct {
			Error   string          `json:"error"`
			Message string          `json:"message"`
			Details json.RawMessage `json:"validation_errors"`
		}
		if json.Unmarshal(raw, &parsed) == nil {
			if parsed.Error != "" {
				apiErr.Code = parsed.Error
			}
			if parsed.Message != "" {
				apiErr.Message = parsed.Message
			}
			apiErr.Details = parsed.Details
		}
		return nil, apiErr
	}
	return resp, nil
}

func (c *Client) postJSON(ctx context.Context, path string, body any, out any) error {
	resp, err := c.do(ctx, http.MethodPost, path, body)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	return json.NewDecoder(resp.Body).Decode(out)
}

func (c *Client) getJSON(ctx context.Context, path string, out any) error {
	resp, err := c.do(ctx, http.MethodGet, path, nil)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	return json.NewDecoder(resp.Body).Decode(out)
}

func (c *Client) deleteReq(ctx context.Context, path string) error {
	resp, err := c.do(ctx, http.MethodDelete, path, nil)
	if err != nil {
		return err
	}
	resp.Body.Close()
	return nil
}

// postSSE — stream POST SSE, yields events on the returned channel.
// The caller should range over events and check errs after the channel closes.
func (c *Client) postSSE(ctx context.Context, path string, body any) (<-chan SseEvent, <-chan error) {
	events := make(chan SseEvent, 16)
	errs := make(chan error, 1)
	go func() {
		defer close(events)
		defer close(errs)
		buf, err := json.Marshal(body)
		if err != nil {
			errs <- fmt.Errorf("marshal: %w", err)
			return
		}
		u, _ := url.JoinPath(c.baseURL, path)
		req, _ := http.NewRequestWithContext(ctx, http.MethodPost, u, bytes.NewReader(buf))
		req.Header = c.headers()
		req.Header.Set("Accept", "text/event-stream")
		resp, err := c.http.Do(req)
		if err != nil {
			errs <- err
			return
		}
		defer resp.Body.Close()
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			raw, _ := io.ReadAll(resp.Body)
			errs <- &Error{Status: resp.StatusCode, Code: fmt.Sprintf("%d", resp.StatusCode), Message: string(raw)}
			return
		}
		scanner := bufio.NewScanner(resp.Body)
		scanner.Buffer(make([]byte, 0, 64*1024), 4*1024*1024)
		var eventName, dataPayload string
		flush := func() {
			if dataPayload == "" {
				eventName, dataPayload = "", ""
				return
			}
			ev := SseEvent{Event: eventName}
			ev.Data = json.RawMessage(dataPayload)
			if eventName == "" {
				var probe struct {
					Event string `json:"event"`
				}
				if err := json.Unmarshal([]byte(dataPayload), &probe); err == nil && probe.Event != "" {
					ev.Event = probe.Event
				} else {
					ev.Event = "message"
				}
			}
			select {
			case events <- ev:
			case <-ctx.Done():
			}
			eventName, dataPayload = "", ""
		}
		for scanner.Scan() {
			line := scanner.Text()
			if line == "" {
				flush()
				continue
			}
			if strings.HasPrefix(line, "event:") {
				eventName = strings.TrimSpace(strings.TrimPrefix(line, "event:"))
			} else if strings.HasPrefix(line, "data:") {
				dataPayload += strings.TrimPrefix(strings.TrimPrefix(line, "data:"), " ")
			}
		}
		flush()
		if err := scanner.Err(); err != nil && err != context.Canceled {
			errs <- err
		}
	}()
	return events, errs
}

// ─── Request types ────────────────────────────────────────────────────────

type SearchRequest struct {
	Query      string `json:"query"`
	SearchType string `json:"search_type,omitempty"`
	Country    string `json:"country,omitempty"`
	Lang       string `json:"lang,omitempty"`
	Limit      int    `json:"limit,omitempty"`
	Page       int    `json:"page,omitempty"`
	Mode       string `json:"mode,omitempty"`
	Rerank     bool   `json:"rerank,omitempty"`
}

type ScrapeRequest struct {
	URL              string `json:"url"`
	Format           string `json:"format,omitempty"`
	MainContentOnly  bool   `json:"main_content_only,omitempty"`
	IncludeImages    bool   `json:"include_images,omitempty"`
	IncludeLinks     bool   `json:"include_links,omitempty"`
	Stealth          bool   `json:"stealth,omitempty"`
	ProxyCountry     string `json:"proxy_country,omitempty"`
}

type CrawlRequest struct {
	URL              string   `json:"url"`
	MaxDepth         int      `json:"max_depth,omitempty"`
	MaxPages         int      `json:"max_pages,omitempty"`
	Format           string   `json:"format,omitempty"`
	Stealth          bool     `json:"stealth,omitempty"`
	UseSitemap       *bool    `json:"use_sitemap,omitempty"`
	IncludePatterns  []string `json:"include_patterns,omitempty"`
	ExcludePatterns  []string `json:"exclude_patterns,omitempty"`
	BrowserProfile   string   `json:"browser_profile,omitempty"`
}

type AnswerRequest struct {
	Query         string  `json:"query"`
	Model         string  `json:"model,omitempty"`
	Stream        bool    `json:"stream,omitempty"`
	Temperature   float64 `json:"temperature,omitempty"`
	MaxTokens     int     `json:"max_tokens,omitempty"`
	ReturnSources bool    `json:"return_sources,omitempty"`
}

type EmbedRequest struct {
	Input any    `json:"input"` // string or []string
	Model string `json:"model,omitempty"`
}

type BrandRequest struct{ URL string `json:"url"` }

type DiffRequest struct {
	URL             string `json:"url"`
	PreviousURL     string `json:"previous_url,omitempty"`
	PreviousContent string `json:"previous_content,omitempty"`
}

type BatchRequest struct {
	URLs   []string `json:"urls"`
	Format string   `json:"format,omitempty"`
}

type MapRequest struct {
	DomainURL         string `json:"domain_url"`
	URLLimit          int    `json:"url_limit,omitempty"`
	Timeout           int    `json:"timeout,omitempty"`
	MaxDepth          int    `json:"max_depth,omitempty"`
	IncludeSubdomains bool   `json:"include_subdomains,omitempty"`
	IgnoreSitemap     bool   `json:"ignore_sitemap,omitempty"`
}

type MapsSearchRequest struct {
	Query    string `json:"query"`
	Location string `json:"location,omitempty"`
	Limit    int    `json:"limit,omitempty"`
	Language string `json:"language,omitempty"`
}

type MapsReviewsRequest struct {
	GoogleURL string `json:"google_url"`
	Limit     int    `json:"limit,omitempty"`
}

type TranscriptRequest struct {
	VideoURL string `json:"video_url"`
	Lang     string `json:"lang,omitempty"`
}

type DocumentsRequest struct {
	URL    string `json:"url"`
	Format string `json:"format,omitempty"`
}

type TranslateRequest struct {
	Text       any    `json:"text"`
	TargetLang string `json:"target_lang"`
	SourceLang string `json:"source_lang,omitempty"`
	Formality  string `json:"formality,omitempty"`
	Model      string `json:"model,omitempty"`
}

type RephraseRequest struct {
	Text       any    `json:"text"`
	TargetLang string `json:"target_lang"`
	Style      string `json:"style,omitempty"`
	Tone       string `json:"tone,omitempty"`
	Model      string `json:"model,omitempty"`
}

type RouteRequest struct {
	Query     string   `json:"query"`
	Targets   []string `json:"targets"`
	Threshold float64  `json:"threshold,omitempty"`
}

type MonitorCreateRequest struct {
	Kind             string `json:"kind"`
	Query            string `json:"query"`
	WebhookURL       string `json:"webhook_url"`
	WebhookSecret    string `json:"webhook_secret,omitempty"`
	FrequencySeconds int    `json:"frequency_seconds,omitempty"`
}

// ─── 19 endpoints ─────────────────────────────────────────────────────────

func (c *Client) Search(ctx context.Context, req SearchRequest) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.postJSON(ctx, "/v1/search", req, &out)
}

func (c *Client) Scrape(ctx context.Context, req ScrapeRequest) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.postJSON(ctx, "/v1/scrape", req, &out)
}

func (c *Client) Crawl(ctx context.Context, req CrawlRequest) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.postJSON(ctx, "/v1/crawl", req, &out)
}

func (c *Client) CrawlStream(ctx context.Context, req CrawlRequest) (<-chan SseEvent, <-chan error) {
	return c.postSSE(ctx, "/v1/crawl/stream", req)
}

func (c *Client) Map(ctx context.Context, req MapRequest) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.postJSON(ctx, "/v1/map", req, &out)
}

func (c *Client) Answer(ctx context.Context, req AnswerRequest) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.postJSON(ctx, "/v1/answer", req, &out)
}

func (c *Client) AnswerStream(ctx context.Context, req AnswerRequest) (<-chan SseEvent, <-chan error) {
	req.Stream = true
	return c.postSSE(ctx, "/v1/answer", req)
}

func (c *Client) Transcript(ctx context.Context, req TranscriptRequest) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.postJSON(ctx, "/v1/transcript", req, &out)
}

func (c *Client) Documents(ctx context.Context, req DocumentsRequest) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.postJSON(ctx, "/v1/documents/parse", req, &out)
}

func (c *Client) MapsSearch(ctx context.Context, req MapsSearchRequest) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.postJSON(ctx, "/v1/maps/search", req, &out)
}

func (c *Client) MapsReviews(ctx context.Context, req MapsReviewsRequest) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.postJSON(ctx, "/v1/maps/reviews", req, &out)
}

func (c *Client) Embed(ctx context.Context, req EmbedRequest) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.postJSON(ctx, "/v1/embed", req, &out)
}

func (c *Client) Route(ctx context.Context, req RouteRequest) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.postJSON(ctx, "/v1/route/classify", req, &out)
}

func (c *Client) Brand(ctx context.Context, req BrandRequest) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.postJSON(ctx, "/v1/brand", req, &out)
}

func (c *Client) Diff(ctx context.Context, req DiffRequest) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.postJSON(ctx, "/v1/diff", req, &out)
}

func (c *Client) Batch(ctx context.Context, req BatchRequest) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.postJSON(ctx, "/v1/batch", req, &out)
}

func (c *Client) Translate(ctx context.Context, req TranslateRequest) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.postJSON(ctx, "/v1/translate", req, &out)
}

func (c *Client) Rephrase(ctx context.Context, req RephraseRequest) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.postJSON(ctx, "/v1/rephrase", req, &out)
}

func (c *Client) MonitorCreate(ctx context.Context, req MonitorCreateRequest) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.postJSON(ctx, "/v1/monitor", req, &out)
}

func (c *Client) MonitorList(ctx context.Context) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.getJSON(ctx, "/v1/monitor", &out)
}

func (c *Client) MonitorGet(ctx context.Context, id string) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.getJSON(ctx, "/v1/monitor/"+id, &out)
}

func (c *Client) MonitorDelete(ctx context.Context, id string) error {
	return c.deleteReq(ctx, "/v1/monitor/"+id)
}

func (c *Client) ListModels(ctx context.Context) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.getJSON(ctx, "/v1/models", &out)
}
