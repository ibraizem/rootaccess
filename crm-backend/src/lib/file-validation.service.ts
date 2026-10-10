import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { MagikaService } from './magika.service';
import { ClamService, ScanResult } from './clam.service';

export interface FileValidationResult {
    isValid: boolean;
    isSafe: boolean;
    detectedType: string;
    typeScore: number;
    scanResult?: ScanResult;
    errors: string[];
}

export interface FileValidationOptions {
    allowedTypes?: string[];
    maxSizeBytes?: number;
    requireScan?: boolean;
    blockDangerousScripts?: boolean;
}

const DEFAULT_OPTIONS: FileValidationOptions = {
    allowedTypes: ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'doc', 'docx', 'xls', 'xlsx', 'csv'],
    maxSizeBytes: 10 * 1024 * 1024, // 10MB
    requireScan: true,
    blockDangerousScripts: true,
};

@Injectable()
export class FileValidationService {
    private readonly logger = new Logger(FileValidationService.name);

    constructor(
        private magika: MagikaService,
        private clam: ClamService,
    ) { }

    /**
     * Valide et scanne un fichier uploadé
     * Combine la détection de type (Magika) et le scan anti-malware (ClamAV)
     */
    async validateFile(
        buffer: Buffer,
        filename: string,
        options: FileValidationOptions = {},
    ): Promise<FileValidationResult> {
        const opts = { ...DEFAULT_OPTIONS, ...options };
        const errors: string[] = [];
        let isValid = true;
        let isSafe = true;

        // 1. Vérification de la taille
        if (opts.maxSizeBytes && buffer.length > opts.maxSizeBytes) {
            errors.push(`File size ${buffer.length} exceeds maximum allowed ${opts.maxSizeBytes}`);
            isValid = false;
        }

        // 2. Détection du type réel avec Magika
        const typeResult = await this.magika.identify(buffer);
        const detectedType = typeResult.label;
        const typeScore = typeResult.score;

        this.logger.debug(`File ${filename}: detected type = ${detectedType} (score: ${typeScore})`);

        // 3. Vérification du type autorisé
        if (opts.allowedTypes && opts.allowedTypes.length > 0) {
            const isTypeAllowed = opts.allowedTypes.some(t =>
                detectedType.toLowerCase().includes(t.toLowerCase())
            );
            if (!isTypeAllowed) {
                errors.push(`File type "${detectedType}" is not allowed. Allowed types: ${opts.allowedTypes.join(', ')}`);
                isValid = false;
            }
        }

        // 4. Blocage des scripts dangereux
        if (opts.blockDangerousScripts && this.magika.isPotentiallyDangerous(detectedType)) {
            errors.push(`Potentially dangerous script detected: ${detectedType}`);
            isValid = false;
            isSafe = false;
        }

        // 5. Scan anti-malware avec ClamAV
        let scanResult: ScanResult | undefined;
        if (opts.requireScan && this.clam.isServiceAvailable()) {
            scanResult = await this.clam.scanBuffer(buffer, filename);

            if (scanResult.isInfected) {
                errors.push(`MALWARE DETECTED: ${scanResult.viruses.join(', ')}`);
                isValid = false;
                isSafe = false;
                this.logger.error(`SECURITY ALERT: Malware detected in ${filename}: ${scanResult.viruses.join(', ')}`);
            }
        } else if (opts.requireScan && !this.clam.isServiceAvailable()) {
            this.logger.warn(`ClamAV not available, skipping malware scan for ${filename}`);
        }

        return {
            isValid,
            isSafe,
            detectedType,
            typeScore,
            scanResult,
            errors,
        };
    }

    /**
     * Valide un fichier et lève une exception si invalide
     */
    async validateFileOrThrow(
        buffer: Buffer,
        filename: string,
        options: FileValidationOptions = {},
    ): Promise<FileValidationResult> {
        const result = await this.validateFile(buffer, filename, options);

        if (!result.isValid) {
            throw new BadRequestException({
                message: 'File validation failed',
                errors: result.errors,
                detectedType: result.detectedType,
            });
        }

        return result;
    }

    /**
     * Valide spécifiquement un document (PDF, DOC, etc.)
     */
    async validateDocument(buffer: Buffer, filename: string): Promise<FileValidationResult> {
        return this.validateFile(buffer, filename, {
            allowedTypes: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'txt', 'rtf'],
            blockDangerousScripts: true,
            requireScan: true,
        });
    }

    /**
     * Valide spécifiquement une image
     */
    async validateImage(buffer: Buffer, filename: string): Promise<FileValidationResult> {
        return this.validateFile(buffer, filename, {
            allowedTypes: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'ico'],
            blockDangerousScripts: true,
            requireScan: true,
        });
    }
}
