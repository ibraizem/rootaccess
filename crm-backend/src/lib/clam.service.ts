import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as NodeClam from 'clamscan';

export interface ScanResult {
    isInfected: boolean;
    viruses: string[];
    scannedAt: Date;
    error?: string;
}

@Injectable()
export class ClamService implements OnModuleInit {
    private readonly logger = new Logger(ClamService.name);
    private clam: any = null;
    private isAvailable = false;

    constructor(private configService: ConfigService) { }

    async onModuleInit() {
        // Ne jamais bloquer le démarrage — ClamAV est optionnel
        this.initialize().catch((e) => {
            this.logger.warn(`ClamAV init failed: ${e}`);
            this.isAvailable = false;
        });
    }

    private async initialize(): Promise<void> {
        try {
            const clamdscanPath = this.configService.get<string>('CLAMAV_SOCKET', '/var/run/clamav/clamd.ctl');
            const clamdscanHost = this.configService.get<string>('CLAMAV_HOST', '127.0.0.1');
            const clamdscanPort = this.configService.get<number>('CLAMAV_PORT', 3310);
            const useTcp = this.configService.get<boolean>('CLAMAV_USE_TCP', false);

            this.clam = await new NodeClam().init({
                removeInfected: false,
                quarantineInfected: false,
                scanLog: null,
                debugMode: false,
                fileList: null,
                scanRecursively: false,
                clamscan: {
                    path: '/usr/bin/clamscan',
                    db: null,
                    scanArchives: true,
                    active: false, // Utilisé uniquement si clamd n'est pas disponible
                },
                clamdscan: {
                    socket: useTcp ? null : clamdscanPath,
                    host: useTcp ? clamdscanHost : null,
                    port: useTcp ? clamdscanPort : null,
                    timeout: 3000,
                    localFallback: true,
                    path: '/usr/bin/clamdscan',
                    configFile: null,
                    multiscan: false,
                    reloadDb: false,
                    active: true,
                    bypassTest: false,
                },
                preference: 'clamdscan',
            });

            this.isAvailable = true;
            this.logger.log('ClamAV initialized successfully');
        } catch (error) {
            this.logger.warn(`ClamAV not available: ${error}. File scanning will be disabled.`);
            this.isAvailable = false;
        }
    }

    /**
     * Scanne un buffer pour détecter des malwares
     */
    async scanBuffer(buffer: Buffer, filename?: string): Promise<ScanResult> {
        if (!this.isAvailable || !this.clam) {
            return {
                isInfected: false,
                viruses: [],
                scannedAt: new Date(),
                error: 'ClamAV not available - scan skipped',
            };
        }

        try {
            // ClamAV ne scanne pas directement les buffers, on utilise un stream
            const Readable = require('stream').Readable;
            const stream = new Readable();
            stream.push(buffer);
            stream.push(null);

            const { isInfected, viruses } = await this.clam.scanStream(stream);

            const result: ScanResult = {
                isInfected,
                viruses: viruses || [],
                scannedAt: new Date(),
            };

            if (isInfected) {
                this.logger.warn(`MALWARE DETECTED in ${filename || 'unknown file'}: ${viruses.join(', ')}`);
            } else {
                this.logger.debug(`File ${filename || 'unknown'} is clean`);
            }

            return result;
        } catch (error: any) {
            this.logger.error(`Scan error for ${filename || 'unknown file'}:`, error);
            return {
                isInfected: false,
                viruses: [],
                scannedAt: new Date(),
                error: error.message,
            };
        }
    }

    /**
     * Scanne un fichier sur le disque
     */
    async scanFile(filePath: string): Promise<ScanResult> {
        if (!this.isAvailable || !this.clam) {
            return {
                isInfected: false,
                viruses: [],
                scannedAt: new Date(),
                error: 'ClamAV not available - scan skipped',
            };
        }

        try {
            const { isInfected, file, viruses } = await this.clam.isInfected(filePath);

            const result: ScanResult = {
                isInfected,
                viruses: viruses || [],
                scannedAt: new Date(),
            };

            if (isInfected) {
                this.logger.warn(`MALWARE DETECTED in ${file}: ${viruses.join(', ')}`);
            }

            return result;
        } catch (error: any) {
            this.logger.error(`Scan error for ${filePath}:`, error);
            return {
                isInfected: false,
                viruses: [],
                scannedAt: new Date(),
                error: error.message,
            };
        }
    }

    /**
     * Vérifie si ClamAV est disponible
     */
    isServiceAvailable(): boolean {
        return this.isAvailable;
    }

    /**
     * Obtient la version de ClamAV
     */
    async getVersion(): Promise<string | null> {
        if (!this.isAvailable || !this.clam) {
            return null;
        }
        try {
            return await this.clam.getVersion();
        } catch {
            return null;
        }
    }
}
