// Détection du type de fichier via magic-bytes (lib `file-type`).
//
// Historique : utilisait Magika (Google's ML content detector via tfjs).
// Coûtait 2-3s de boot + ~200 MB de node_modules pour un usage où le détail
// "détection ML très précise" n'apporte rien — magic-bytes détecte 100+ types
// MIME standards instantanément et sans modèle.
//
// API préservée : `identify(buffer)` retourne `{ label, score }` pour compat
// avec les call sites (`signature.service.ts`, `result-unit.service.ts`,
// `MagikaFileValidationPipe`). `score=1.0` pour les détections magic-bytes
// (déterministes), `score=0.0` quand le type n'est pas reconnu.
//
// Le nom `MagikaService` est conservé pour ne pas casser les imports — le
// renommer impliquerait de toucher 5+ services. Trade-off : nom historique
// inadéquat mais zéro friction de refactor.

import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';

// MIME types considérés comme dangereux pour les uploads CRM (scripts,
// exécutables natifs, archives auto-extractibles…). Plus large que `file-type`
// natif — on liste explicitement ce qu'on ne veut PAS accepter.
const DANGEROUS_MIME_TYPES = new Set<string>([
  'application/x-msdownload', // .exe
  'application/x-executable',
  'application/x-elf',
  'application/x-mach-binary',
  'application/x-sharedlib',
  'application/vnd.android.package-archive', // .apk
  'application/x-dosexec',
  'application/javascript',
  'text/javascript',
  'application/x-sh',
  'application/x-shellscript',
  'application/x-python-code',
  'text/x-python',
  'application/x-perl',
  'application/x-ruby',
  'application/x-php',
  'application/x-msdos-program',
  'application/x-bat',
]);

// Extensions à bloquer en complément du MIME (cas où file-type renvoie
// `undefined` mais l'extension trahit un script).
const DANGEROUS_EXTENSIONS = new Set<string>([
  'exe', 'dll', 'so', 'dylib', 'apk', 'dex',
  'sh', 'bash', 'zsh', 'fish', 'ps1', 'bat', 'cmd',
  'js', 'mjs', 'ts', 'py', 'rb', 'pl', 'php',
]);

@Injectable()
export class MagikaService {
  private readonly logger = new Logger(MagikaService.name);

  constructor(private prisma: PrismaService) {}

  /// Identifie le type d'un buffer via magic-bytes.
  /// Cache SHA-256 → (label, score) en DB (`FileAnalysisCache`) pour ne pas
  /// re-analyser un fichier déjà vu.
  async identify(buffer: Buffer): Promise<{ label: string; score: number }> {
    const hash = this.calculateHash(buffer);

    // 1. Cache check
    try {
      const cached = await this.prisma.fileAnalysisCache.findUnique({
        where: { hash },
      });
      if (cached) {
        this.logger.debug(
          `Cache hit for hash: ${hash.substring(0, 8)}... -> ${cached.label}`,
        );
        return { label: cached.label, score: cached.score };
      }
    } catch (cacheErr) {
      this.logger.warn('Cache lookup failed:', cacheErr);
    }

    // 2. Détection magic-bytes via `file-type` (dynamic import car ESM-only).
    //
    // On retourne l'**extension** (ex: 'pdf', 'png', 'jpg') et non le MIME
    // complet, pour rester compat avec le comportement historique Magika :
    // les call sites font des `if (label === 'pdf')` (cf. signature.service)
    // qui doivent continuer de matcher.
    let label = 'unknown';
    let score = 0.0;
    try {
      const ft = await import('file-type');
      const result = await ft.fromBuffer(buffer);
      if (result?.ext) {
        label = result.ext;
        score = 1.0; // déterministe, pas de probabilité
      }
    } catch (e: any) {
      this.logger.warn(`file-type detection failed: ${e.message}`);
    }

    // 3. Store in cache (fire-and-forget, ne pas bloquer sur erreur write
    // concurrent — un autre worker peut avoir inséré entre-temps).
    try {
      await this.prisma.fileAnalysisCache.create({
        data: { hash, label, score },
      });
    } catch (error: any) {
      this.logger.warn(`Cache write skipped: ${error.message}`);
    }

    return { label, score };
  }

  /// Calcule le hash SHA-256 d'un buffer (clé de cache).
  private calculateHash(buffer: Buffer): string {
    return createHash('sha256').update(buffer).digest('hex');
  }

  /// Vérifie si le type détecté correspond à un script/exécutable dangereux.
  /// Combine MIME type + extension (au cas où l'un manque).
  isPotentiallyDangerous(label: string): boolean {
    const lower = label.toLowerCase();
    if (DANGEROUS_MIME_TYPES.has(lower)) return true;
    // Si l'extension détectée (ex: "exe", "py") est dans la blacklist.
    if (DANGEROUS_EXTENSIONS.has(lower)) return true;
    // Fallback : matching partiel sur les fragments connus (legacy).
    const dangerousFragments = [
      'executable', 'shellscript', 'msdownload', 'javascript',
      'python', 'shell', 'powershell', 'php', 'ruby', 'perl',
      'batch', 'vbscript',
    ];
    return dangerousFragments.some((d) => lower.includes(d));
  }

  /// Vérifie si le buffer correspond à l'un des types MIME attendus.
  /// `expectedTypes` peut contenir des MIME complets (`application/pdf`) ou
  /// des fragments (`pdf`, `image`). Match par includes (lowercase).
  async validateFileType(
    buffer: Buffer,
    expectedTypes: string[],
  ): Promise<{ isValid: boolean; detectedType: string }> {
    const result = await this.identify(buffer);
    const detectedLower = result.label.toLowerCase();
    const isValid = expectedTypes.some((type) =>
      detectedLower.includes(type.toLowerCase()),
    );
    return { isValid, detectedType: result.label };
  }
}
