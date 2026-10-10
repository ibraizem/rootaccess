// RaApiService — proxy NestJS → backend Rust RA.
//
// Deux modes d'authentification vers RA :
//
//   1. **Service-account (`proxyServiceAccount`)** — Allax CRM consomme RA
//      en mode wholesale via une clé API dédiée injectée dans `X-API-Key`.
//      Toutes les requêtes sont attribuées à l'org RA `allax-saas` (org
//      machine, cf. migrations/20260524_allax_saas_serviceaccount.sql).
//      Le tracking par user-final (qui-a-consommé-quoi) reste interne à
//      Allax via Prisma `AllaxUsageRecord`.
//      **C'est le mode utilisé par `AllaxProxyController`** qui expose
//      `/api/allax/v{1,2}/*` au frontend CRM.
//
//   2. **Per-user JWT (`post`, `mapsSearch`, etc.)** — legacy, garde l'auth
//      par-utilisateur (JWT better-auth via JWKS). Utilisé en interne par
//      certains services (LeadsService.mapsSearch etc.) qui n'ont pas
//      encore été migrés sur le mode service-account.

import {
  Injectable,
  Logger,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request } from 'express';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class RaApiService {
  private readonly logger = new Logger(RaApiService.name);
  private readonly raBaseUrl: string;
  private readonly allaxApiKey: string;

  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {
    this.raBaseUrl =
      this.config.get<string>('RA_API_URL') || 'http://localhost:3000';
    this.allaxApiKey =
      this.config.get<string>('RA_ALLAX_API_KEY') ||
      'ra_allax_dev_change_me_in_prod_via_dashboard_keys';
  }

  // ────────────────────────────────────────────────────────────────────
  // Mode service-account (Allax wholesale → RA)
  // ────────────────────────────────────────────────────────────────────

  /// Forward HTTP générique vers RA avec la clé API service-account Allax.
  /// Préserve le verbe, le path, les query params et le body, et relaie le
  /// status + Content-Type + corps brut (JSON ou binaire — exports PDF/pptx,
  /// blobs, etc.). Le caller (`AllaxProxyController`) ne décide pas du type
  /// de retour : il relaie tel quel.
  async proxyServiceAccount(
    method: string,
    path: string,
    body: unknown,
    queryString?: string,
  ): Promise<{ status: number; contentType: string; data: Buffer }> {
    const fullPath = queryString && queryString.length > 0
      ? `${path}?${queryString}`
      : path;
    const url = `${this.raBaseUrl}${fullPath}`;
    const upper = method.toUpperCase();
    const isWriteVerb = upper === 'POST' || upper === 'PUT' || upper === 'PATCH' || upper === 'DELETE';
    try {
      const resp = await firstValueFrom(
        this.http.request<ArrayBuffer>({
          method: upper,
          url,
          data: isWriteVerb ? body : undefined,
          headers: {
            'X-API-Key': this.allaxApiKey,
            'Content-Type': 'application/json',
            Accept: 'application/json, application/pdf, application/octet-stream, */*',
          },
          timeout: 120_000,
          responseType: 'arraybuffer',
          // Ne lève PAS sur 4xx/5xx — on relaie le status au client.
          validateStatus: () => true,
        }),
      );
      const contentType =
        (resp.headers?.['content-type'] as string) ||
        'application/octet-stream';
      return {
        status: resp.status,
        contentType,
        data: Buffer.from(resp.data),
      };
    } catch (e: any) {
      this.logger.warn(`RA proxy ${upper} ${fullPath} unreachable: ${e?.message ?? e}`);
      throw new HttpException(
        `RA backend unreachable: ${e?.message ?? 'unknown'}`,
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  /// Extrait un JWT user en appelant `/api/auth/token` côté better-auth.
  /// Forward les cookies du request entrant pour que better-auth reconnaisse
  /// la session. Le plugin `jwt` de better-auth est exposé en `StrictEndpoint`
  /// HTTP, pas en méthode directe sur `auth.api` — on fait donc un round-trip
  /// HTTP interne (loopback localhost, latence négligeable).
  /// Wrapper générique : POST JSON vers RA en mode service-account.
  /// Le paramètre `req` est conservé pour la compat de signature avec les
  /// call sites existants (LeadsService, BrainService, OcrService) mais
  /// son contenu est ignoré — l'auth RA passe désormais par `X-API-Key`.
  async post<T = unknown>(
    _req: Request,
    path: string,
    body: unknown,
    timeout?: number,
  ): Promise<T> {
    const url = `${this.raBaseUrl}${path}`;
    try {
      const resp = await firstValueFrom(
        this.http.post<T>(url, body, {
          headers: {
            'X-API-Key': this.allaxApiKey,
            'Content-Type': 'application/json',
          },
          timeout: timeout ?? 120_000,
        }),
      );
      return resp.data;
    } catch (e: any) {
      const status = e?.response?.status ?? 502;
      const msg = e?.response?.data?.error ?? e?.message ?? 'RA unreachable';
      this.logger.warn(`RA ${path} → ${status} : ${msg}`);
      throw new HttpException(`RA ${path}: ${msg}`, status);
    }
  }

  /// Wrapper générique : GET JSON depuis RA en mode service-account.
  /// Pas de `req` : l'auth RA passe par `X-API-Key`. Utilisé pour lire le
  /// statut d'un job (ex. `/v1/solar/jobs/:id`).
  async getJson<T = unknown>(path: string): Promise<T> {
    const url = `${this.raBaseUrl}${path}`;
    try {
      const resp = await firstValueFrom(
        this.http.get<T>(url, {
          headers: { 'X-API-Key': this.allaxApiKey },
          timeout: 60_000,
        }),
      );
      return resp.data;
    } catch (e: any) {
      const status = e?.response?.status ?? 502;
      const msg = e?.response?.data?.error ?? e?.message ?? 'RA unreachable';
      this.logger.warn(`RA ${path} → ${status} : ${msg}`);
      throw new HttpException(`RA ${path}: ${msg}`, status);
    }
  }

  // ── Endpoints typés (les call sites internes peuvent ignorer post()) ──

  /// Maps : recherche de POI par requête texte (industrie + localisation).
  /// Cf. crates/neuro-api/src/handlers/maps.rs::maps_search_handler.
  async mapsSearch(
    req: Request,
    params: {
      query: string;
      location?: string;
      language?: string;
      limit?: number;
    },
  ): Promise<RaMapsSearchResponse> {
    return this.post<RaMapsSearchResponse>(req, '/v1/maps/search', params);
  }

  /// Maps : reviews scrapées d'un POI précis (Google Maps url ou place_id).
  async mapsReviews(
    req: Request,
    params: { url?: string; place_id?: string; limit?: number },
  ): Promise<RaMapsReviewsResponse> {
    return this.post<RaMapsReviewsResponse>(req, '/v1/maps/reviews', params);
  }

  /// Maps : galerie photos d'un POI (au-delà du thumbnail unique exposé
  /// dans `/v1/maps/search`). Scrape la page POI Google Maps et extrait
  /// les URLs `lh3.googleusercontent.com` (CDN signé, valide quelques jours).
  async mapsPhotos(
    req: Request,
    params: { google_url: string; limit?: number },
  ): Promise<RaMapsPhotosResponse> {
    return this.post<RaMapsPhotosResponse>(req, '/v1/maps/photos', params);
  }

  /// Scrape single-page : récupère le contenu Markdown nettoyé d'une URL.
  async scrape(
    req: Request,
    params: {
      url: string;
      formats?: Array<'markdown' | 'html' | 'text'>;
      stealth?: boolean;
      country?: string;
    },
  ): Promise<RaScrapeResponse> {
    return this.post<RaScrapeResponse>(req, '/v1/scrape', params);
  }

  /// Search : `/v1/search` — moteur de recherche multi-type avec filtres.
  /// Types: general, news, images, videos, shopping, academic.
  async search(
    req: Request,
    params: {
      query: string;
      search_type?: string;
      country?: string;
      freshness?: string;
      lang?: string;
      domains?: string;
      limit?: number;
      page?: number;
      denoise?: boolean;
    },
  ): Promise<RaSearchResponse> {
    return this.post<RaSearchResponse>(req, '/v1/search', params);
  }

  /// Answer : RAG complet avec recherche web + synthèse LLM. Remplace Ollama
  /// direct côté NestJS (cf. AiService — Ollama n'a plus d'utilité, RA expose
  /// les LLMs locaux + Cerebras/OpenAI/Anthropic via BYOK).
  async answer(
    req: Request,
    params: {
      query: string;
      model?: string;
      depth?: 'fast' | 'balanced' | 'deep';
      include_sources?: boolean;
    },
  ): Promise<RaAnswerResponse> {
    return this.post<RaAnswerResponse>(req, '/v1/answer', params);
  }

  /// Chat pur (sans RAG ni search web).
  /// Utilise /v1/chat qui applique le chat template du modèle et supporte
  /// le format messages standard [{role, content}].
  async chat(
    params: {
      messages: Array<{ role: string; content: string }>;
      model?: string;
      max_tokens?: number;
      temperature?: number;
    },
  ): Promise<RaChatResponse> {
    const safeMaxTokens = Math.min(params.max_tokens ?? 512, 4096);

    const resp = await this.post<RaChatResponse>(
      undefined as any,
      '/v1/chat',
      {
        messages: params.messages,
        model: params.model ?? 'ra_rapide',
        max_tokens: safeMaxTokens,
        temperature: params.temperature ?? 0.7,
        stream: false,
      },
      600_000,
    );
    // Strip<think>...</think> tags — LFM2.5 and other thinking models
    // put reasoning in think tags but the real answer is what follows.
    let cleanAnswer = resp.answer ?? '';
    const thinkStart = cleanAnswer.indexOf('<think>');
    if (thinkStart !== -1) {
      const thinkEnd = cleanAnswer.indexOf('</think>', thinkStart);
      if (thinkEnd !== -1) {
        cleanAnswer = cleanAnswer.slice(thinkEnd + 9).trim();
      } else {
        // Unclosed think tag — everything is thinking, no real answer
        cleanAnswer = '';
      }
    }

    return {
      answer: cleanAnswer,
      total_tokens: resp.total_tokens,
      latency_ms: resp.latency_ms,
    };
  }

  /// Embeddings : vectorise N textes via le slot embedding default côté RA
  /// (BGE-m3 multilingue 1024-dim par défaut). Utilisé par le Brain
  /// Briefing pour clusteriser les Leads gagnés en personas.
  /// Coût : €0.0001 / 1k tokens (cf. `EMBED_PER_1K_TOKENS_EUR`).
  async embed(
    req: Request,
    texts: string[],
  ): Promise<RaEmbedResponse> {
    return this.post<RaEmbedResponse>(req, '/v1/embed', { input: texts });
  }

  /// Documents/parse-bytes : OCR + extraction texte d'un fichier (PDF ou
  /// image) uploadé en multipart. Remplace tesseract.js + pdf-parse côté
  /// NestJS — l'OCR pur Rust est ~10× plus rapide (lopdf + vision LLM) et
  /// libère ~50 MB de node_modules. Le content-type est un hint, RA
  /// re-détecte via magic bytes.
  async parseBytes(
    _req: Request,
    buffer: Buffer,
    filename: string,
    mimeType?: string,
  ): Promise<RaParseBytesResponse> {
    const form = new FormData();
    // `Blob` global est dispo en Node 18+ / Bun. Le mime injecté est un
    // hint pour multipart ; RA re-détecte via magic bytes côté handler.
    const blob = new Blob([new Uint8Array(buffer)], {
      type: mimeType || 'application/octet-stream',
    });
    form.append('file', blob, filename);
    try {
      const resp = await firstValueFrom(
        this.http.post<RaParseBytesResponse>(
          `${this.raBaseUrl}/v1/documents/parse-bytes`,
          form,
          {
            headers: { 'X-API-Key': this.allaxApiKey },
            timeout: 120_000, // OCR vision LLM peut être long sur image complexe
            maxContentLength: Infinity,
            maxBodyLength: Infinity,
          },
        ),
      );
      return resp.data;
    } catch (e: any) {
      const status = e?.response?.status ?? 502;
      const msg =
        e?.response?.data?.error ?? e?.message ?? 'RA parse-bytes KO';
      this.logger.warn(`RA /v1/documents/parse-bytes → ${status} : ${msg}`);
      throw new HttpException(`RA parse-bytes: ${msg}`, status);
    }
  }
}

// ── Types de réponse RA (sous-set utilisé côté CRM) ─────────────────────

export interface RaSearchResponse {
  results: Array<{
    title: string;
    link: string;
    snippet: string;
    source: string;
    published_date?: string;
  }>;
  metadata: {
    query: string;
    total_results: number;
    latency_ms: number;
    page: number;
    limit: number;
    search_type: string;
  };
}

export interface RaMapsSearchResponse {
  results: Array<{
    name?: string;
    address?: string;
    phone?: string;
    website?: string;
    rating?: number;
    review_count?: number;
    google_maps_url?: string;
    category?: string;
    categories?: string[];
    place_id?: string;
    lat?: number;
    lng?: number;
    /// URL miniature Google (lh3.googleusercontent.com signée).
    /// Compense la perte des photos Google Places API depuis la migration
    /// vers RA — 1 photo par POI au lieu de la galerie complète. Suffisant
    /// pour afficher l'avatar du POI dans le drawer Lead.
    thumbnail_url?: string;
  }>;
  total: number;
  latency_ms: number;
}

export interface RaMapsReviewsResponse {
  reviews: Array<{
    author?: string;
    rating?: number;
    text: string;
    date_text?: string;
  }>;
  total: number;
  latency_ms: number;
}

export interface RaScrapeResponse {
  url: string;
  content?: { markdown?: string; html?: string; text?: string };
  title?: string;
  status_code?: number;
  latency_ms: number;
}

export interface RaAnswerResponse {
  answer: string;
  sources: Array<{
    title: string;
    link: string;
    snippet: string;
    source: string;
    published_date?: string;
  }>;
  latency_ms: number;
  metadata: {
    model: string;
    tokens?: number;
    sources_count: number;
    search_type: string;
    format: string;
  };
  permalink?: string | null;
}

export interface RaChatResponse {
  answer: string;
  total_tokens: number;
  latency_ms: number;
}

export interface RaMapsPhotosResponse {
  google_url: string;
  count: number;
  photos: Array<{
    url: string;
    width?: number;
    height?: number;
  }>;
  latency_ms: number;
  cost: number;
  cached: boolean;
}

export interface RaEmbedResponse {
  object: string;
  data: Array<{ object: string; index: number; embedding: number[] }>;
  model: string;
  embedding_dim: number;
  usage: { prompt_tokens: number; total_tokens: number };
}

export interface RaParseBytesResponse {
  /// Filename original passé en upload (équivalent du champ `url` du
  /// DocumentResponse côté /v1/documents/parse).
  url: string;
  title: string;
  /// Texte extrait (PDF → texte plain, image → OCR par vision LLM).
  content: string;
  /// 'pdf' | 'image' | 'text'.
  doc_type: string;
  /// Nombre de pages (PDF uniquement, None pour images).
  page_count?: number | null;
  word_count: number;
  latency_ms: number;
}
