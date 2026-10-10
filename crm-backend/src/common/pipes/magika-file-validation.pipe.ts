// Pipe NestJS qui valide le type d'un fichier uploadé via magic-bytes
// (lib `file-type`). Reject les exécutables / scripts dangereux.
//
// Historique : utilisait Magika (Google ML, lourd). Maintenant magic-bytes
// pur — instantané, déterministe, suffisant pour les uploads CRM (PDF, image,
// docx, …). Le nom `MagikaFileValidationPipe` est conservé pour ne pas
// casser les `@UsePipes(...)` qui le référencent.

import {
  ArgumentMetadata,
  BadRequestException,
  Injectable,
  Logger,
  PipeTransform,
} from '@nestjs/common';

const DANGEROUS_EXTENSIONS = new Set<string>([
  'exe', 'dll', 'so', 'dylib', 'apk', 'dex',
  'sh', 'bash', 'ps1', 'bat', 'cmd',
  'js', 'mjs', 'py', 'rb', 'pl', 'php',
]);

@Injectable()
export class MagikaFileValidationPipe implements PipeTransform {
  private readonly logger = new Logger(MagikaFileValidationPipe.name);

  async transform(value: Express.Multer.File, _metadata: ArgumentMetadata) {
    if (!value) return value;

    if (Array.isArray(value)) {
      throw new BadRequestException(
        'Multiple files validation not yet implemented in this pipe',
      );
    }

    try {
      const ft = await import('file-type');
      const result = await ft.fromBuffer(value.buffer);

      if (!result) {
        // Type inconnu via magic-bytes — probablement texte brut ou format
        // exotique. On laisse passer mais on log pour audit.
        this.logger.debug(
          `Unrecognized magic-bytes for ${value.originalname} — passthrough`,
        );
        (value as any).magika = { mime: 'unknown', score: 0 };
        return value;
      }

      const mime = result.mime;
      const ext = result.ext;
      this.logger.log(`Detected: ${mime} (.${ext})`);

      // Bloque les exécutables / scripts.
      if (DANGEROUS_EXTENSIONS.has(ext)) {
        throw new BadRequestException(
          `File type .${ext} (${mime}) is not allowed for security reasons.`,
        );
      }

      // Stocke la détection sur le fichier pour les consumers downstream.
      (value as any).magika = { mime, score: 1.0 };
    } catch (error: any) {
      if (error instanceof BadRequestException) throw error;
      // Erreurs de détection : on log mais on laisse passer (fallback).
      this.logger.error(`file-type detection failed: ${error.message}`);
    }

    return value;
  }
}
