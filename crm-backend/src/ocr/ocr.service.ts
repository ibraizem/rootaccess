// OcrService — analyse de documents PDF/image pour les attestations RC PRO
// BTP (extraction SIRET, date d'expiration, mots-clés métier).
//
// Historique : utilisait `tesseract.js` (~30 MB, WASM single-thread) +
// `pdf-parse` (~10 MB) côté Node. OCR pure Rust côté RA est ~10× plus
// rapide (lopdf pur Rust + vision LLM via GGUF mmproj) et libère ~50 MB
// de node_modules + ~2-3s de boot NestJS.
//
// L'analyseur ne fait plus que l'orchestration : lit le buffer, l'envoie
// à RA `/v1/documents/parse-bytes`, applique les regex métier sur le
// texte extrait. Toute la complexité OCR est déléguée au backend Rust.

import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { RaApiService } from '../ra-api/ra-api.service';

export interface OcrResult {
  rawTextLength?: number;
  extractedSiret?: string | null;
  expiryDate?: string | null;
  foundActivities?: string[];
  warning?: string;
  error?: string;
}

@Injectable()
export class OcrService {
  private readonly logger = new Logger(OcrService.name);

  constructor(private readonly raApi: RaApiService) {}

  /// Analyse un document PDF ou image et extrait les infos métier.
  /// `req` est la requête HTTP entrante du user (nécessaire pour récupérer
  /// son JWT et le forwarder vers RA).
  async analyzeDocument(
    filePath: string,
    mimeType: string,
    req: any,
  ): Promise<OcrResult> {
    try {
      this.logger.log(`OCR via RA pour ${filePath} (${mimeType})`);

      // Lecture du buffer + délégation à RA via parseBytes.
      const buffer = fs.readFileSync(filePath);
      const filename = path.basename(filePath);

      let text = '';
      try {
        const parsed = await this.raApi.parseBytes(
          req,
          buffer,
          filename,
          mimeType,
        );
        text = parsed.content || '';
        this.logger.log(
          `RA extract OK : doc_type=${parsed.doc_type} chars=${text.length} ${parsed.latency_ms}ms`,
        );
      } catch (raErr: any) {
        // Si RA renvoie 503 (pas de vision LLM chargé pour les images), ou
        // PDF illisible (scanné sans OCR), on log + texte vide → warning.
        this.logger.warn(`RA parseBytes KO : ${raErr.message}`);
        text = '';
      }

      if (!text || text.trim() === '') {
        return {
          warning:
            'Aucun texte lisible détecté. Vérification manuelle requise.',
        };
      }

      // Extraction métier via regex sur le texte renvoyé par RA.
      const siretMatch = text.match(/\b\d{14}\b/);

      // Dates au format JJ/MM/AAAA ou JJ-MM-AAAA
      const dateMatches = text.match(/\b\d{2}[\/\-]\d{2}[\/\-]\d{4}\b/g);

      // Date la plus tardive = souvent l'échéance/fin de validité d'une
      // attestation d'assurance.
      let expiryDate: string | null = null;
      if (dateMatches && dateMatches.length > 0) {
        const dates = dateMatches
          .map((d) => {
            const [day, month, year] = d.replace(/\-/g, '/').split('/');
            return new Date(`${year}-${month}-${day}`).getTime();
          })
          .filter((t) => !isNaN(t));
        if (dates.length > 0) {
          expiryDate = new Date(Math.max(...dates)).toISOString();
        }
      }

      // Mots-clés métier fréquents dans les attestations RC PRO BTP.
      const keywords = [
        'plomberie',
        'chauffage',
        'maçonnerie',
        'entreprise de maçonnerie',
        'démolition',
        'électricité',
        'menuiserie',
        'peinture',
        'couverture',
        'charpente',
        'gros oeuvre',
        'second oeuvre',
      ];
      const lowerText = text.toLowerCase();
      const foundActivities = keywords.filter((k) => lowerText.includes(k));

      return {
        rawTextLength: text.length,
        extractedSiret: siretMatch ? siretMatch[0] : null,
        expiryDate,
        foundActivities,
      };
    } catch (error: any) {
      this.logger.error(
        `Erreur lors de l'analyse OCR: ${error.message}`,
        error.stack,
      );
      return { error: error.message };
    }
  }
}
