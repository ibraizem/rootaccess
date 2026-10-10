// Façade typée pour les agents Mastra / CHARLY → RaApiService.

import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { RaApiService } from '../ra-api/ra-api.service';

@Injectable()
export class RaToolsService {
  constructor(private readonly raApi: RaApiService) {}

  search(
    req: Request,
    params: {
      query: string;
      search_type?: string;
      country?: string;
      freshness?: string;
      lang?: string;
      limit?: number;
    },
  ) {
    return this.raApi.search(req, params);
  }

  answer(
    req: Request,
    params: {
      query: string;
      model?: string;
      depth?: 'fast' | 'balanced' | 'deep';
      include_sources?: boolean;
    },
  ) {
    return this.raApi.answer(req, params);
  }

  mapsSearch(
    req: Request,
    params: {
      query: string;
      location?: string;
      language?: string;
      limit?: number;
    },
  ) {
    return this.raApi.mapsSearch(req, params);
  }

  scrape(
    req: Request,
    params: {
      url: string;
      formats?: Array<'markdown' | 'html' | 'text'>;
      stealth?: boolean;
    },
  ) {
    return this.raApi.scrape(req, params);
  }

  embed(req: Request, texts: string[]) {
    return this.raApi.embed(req, texts);
  }

  chat(
    params: {
      messages: Array<{ role: string; content: string }>;
      model?: string;
      max_tokens?: number;
      temperature?: number;
    },
  ) {
    return this.raApi.chat(params);
  }

  /// Proxy générique vers routes leads RA (`/v1/leads/*`, `/v2/leads/*`, etc.).
  proxyLeads(
    method: string,
    path: string,
    body?: unknown,
    queryString?: string,
  ) {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    return this.raApi.proxyServiceAccount(method, normalized, body ?? null, queryString);
  }
}
