import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { BullChatConfig, BullChatStatus, IncomingWhatsAppMessage } from './bullchat.types';

/**
 * BullChat — Baileys WhatsApp gateway service.
 *
 * Manages a persistent WhatsApp Web connection using the Baileys library
 * (whiskeysockets).
 */
@Injectable()
export class BullChatService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BullChatService.name);

  private sock: any = null;
  private authState: any = null;
  private config: BullChatConfig | null = null;
  private status: BullChatStatus = { connected: false };
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private baileysModule: any = null;

  private raTools: any = null;

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    // Auto-start if an active WhatsAppConfig exists
    try {
      const configs = await this.prisma.whatsAppConfig.findMany({
        where: { isActive: true },
      });
      for (const cfg of configs) {
        this.logger.log(`Auto-start BullChat for workspace ${cfg.workspaceId}`);
        this.start({
          workspaceId: cfg.workspaceId,
          phoneNumber: cfg.phoneNumber,
          authDir: cfg.authDir || undefined,
        }).catch((e) => this.logger.warn(`Auto-start failed: ${e.message}`));
      }
    } catch (e: any) {
      this.logger.warn(`BullChat auto-start check failed: ${e.message}`);
    }
  }

  async onModuleDestroy() {
    await this.disconnect();
  }

  // ── Public API ──────────────────────────────────────────────

  getStatus(): BullChatStatus {
    return { ...this.status };
  }

  isConnected(): boolean {
    return this.status.connected;
  }

  /**
   * Start (or reconfigure) the Baileys gateway with the given config.
   * If already connected, disconnects first.
   */
  async start(config: BullChatConfig): Promise<void> {
    if (this.sock) {
      await this.disconnect();
    }
    this.config = config;
    await this.initBaileys();
  }

  async disconnect(): Promise<void> {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.sock) {
      try {
        this.sock.ws?.close();
        this.sock.end({ logout: true });
      } catch { /* ignore */ }
      this.sock = null;
    }
    this.status = { connected: false };
    this.logger.log('BullChat déconnecté');
  }

  /**
   * Send a text message to a WhatsApp number.
   */
  async sendMessage(to: string, text: string): Promise<void> {
    if (!this.sock) {
      throw new Error('BullChat non connecté');
    }
    const jid = this.normalizeJid(to);
    await this.sock.sendMessage(jid, { text });
    this.logger.debug(`Message envoyé à ${jid}`);
  }

  // ── Baileys init ────────────────────────────────────────────

  private async initBaileys(): Promise<void> {
    try {
      this.baileysModule = await Function('return import("@whiskeysockets/baileys")')();
    } catch (e: any) {
      this.logger.error('Impossible de charger Baileys:', e.message);
      this.status.lastError = `Baileys load failed: ${e.message}`;
      return;
    }

    const { default: makeWASocket, DisconnectReason, useMultiFileAuthState, fetchLatestBaileysVersion } = this.baileysModule;

    const authDir = this.config?.authDir ?? '.baileys-auth';

    const { state, saveCreds } = await useMultiFileAuthState(authDir);

    const { version } = await fetchLatestBaileysVersion();

    this.sock = makeWASocket({
      version,
      auth: state,
      printQRInTerminal: true,
      logger: undefined as any, // silence Baileys pino logger
      syncFullHistory: false,
    });

    this.authState = { saveCreds };

    this.sock.ev.on('creds.update', () => {
      this.authState?.saveCreds();
    });

    this.sock.ev.on('connection.update', (update: any) => {
      const { connection, lastDisconnect, qr } = update;
      if (qr) {
        this.status = { ...this.status, pairingCode: qr, connected: false };
        this.logger.log('📱 Nouveau QR code WhatsApp généré');
      }
      if (connection === 'open') {
        const phone = this.sock?.user?.id?.split(':')[0];
        this.status = {
          connected: true,
          phoneNumber: phone || this.config?.phoneNumber,
          lastError: undefined,
        };
        this.logger.log(`✅ BullChat connecté (${phone || 'inconnu'})`);
      }
      if (connection === 'close') {
        this.status = { connected: false, lastError: 'Déconnecté' };
        const shouldReconnect = (lastDisconnect?.error as any)?.output?.statusCode !== 401;
        if (shouldReconnect && this.config?.autoReconnect !== false) {
          this.logger.warn('BullChat déconnecté, reconnexion dans 5s…');
          this.reconnectTimer = setTimeout(() => this.initBaileys(), 5000);
        }
      }
    });

    this.sock.ev.on('messages.upsert', async (upsert: any) => {
      if (upsert.type !== 'notify') return;
      for (const msg of upsert.messages) {
        await this.handleIncoming(msg);
      }
    });
  }

  // ── Message handling ────────────────────────────────────────

  private async handleIncoming(msg: any): Promise<void> {
    try {
      if (!msg.key || msg.key.fromMe) return;
      const from = msg.key.remoteJid;
      if (!from) return;

      // Readable text
      const text = msg.message?.conversation
        || msg.message?.extendedTextMessage?.text
        || '';

      // Voice message
      const voice = msg.message?.audioMessage;
      const image = msg.message?.imageMessage;

      if (voice) {
        await this.handleVoiceMessage(from, voice, msg);
      } else if (text.trim()) {
        await this.handleTextMessage(from, text.trim());
      }
    } catch (e: any) {
      this.logger.error(`Erreur traitement message: ${e.message}`);
    }
  }

  private async handleTextMessage(from: string, text: string): Promise<void> {
    this.logger.log(`💬 WhatsApp text from ${from}: ${text.substring(0, 80)}`);

    const response = `Reçu: "${text}" — Agent IA déconnecté.`;
    await this.sendMessage(from, response);
  }

  private async handleVoiceMessage(from: string, voice: any, msg: any): Promise<void> {
    this.logger.log(`🎤 WhatsApp voice from ${from}`);

    await this.sendMessage(from, '🔍 Je traite votre message vocal…');

    try {
      const buffer = await this.downloadAudio(msg);
      const transcribed = await this.transcribeAudio(buffer, voice?.mimetype || 'audio/ogg');
      const text = transcribed.text || '';

      if (!text.trim()) {
        await this.sendMessage(from, '❌ Je n\'ai pas pu comprendre le message vocal.');
        return;
      }

      this.logger.log(`📝 Transcrit: ${text.substring(0, 120)}`);
    const response = `Reçu (audio transcrit): "${text}" — Agent IA déconnecté.`;

      await this.sendMessage(from, response);
    } catch (e: any) {
      this.logger.error(`Erreur transcription vocale: ${e.message}`);
      await this.sendMessage(from, '❌ Erreur lors du traitement audio. Réessayez.');
    }
  }

  // ── Audio download + transcription ──────────────────────────

  private async downloadAudio(msg: any): Promise<Buffer> {
    if (!this.sock) throw new Error('Non connecté');
    const stream = await this.sock.downloadMediaMessage(msg, 'buffer', {});
    if (Buffer.isBuffer(stream)) {
      return stream;
    }
    return Buffer.from(stream as Uint8Array);
  }

  private async transcribeAudio(buffer: Buffer, mimetype: string): Promise<{ text: string }> {
    const raApiUrl = process.env.RA_API_URL || 'http://localhost:3000';
    const apiKey = process.env.RA_ALLAX_API_KEY;

    const formData = new FormData();
    const blob = new Blob([buffer as unknown as BlobPart], { type: mimetype });
    formData.append('file', blob, 'voice.ogg');

    const res = await fetch(`${raApiUrl}/v1/transcribe`, {
      method: 'POST',
      headers: {
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: formData,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Transcription API error ${res.status}: ${errText}`);
    }

    return res.json();
  }

  // ── Helpers ─────────────────────────────────────────────────

  private normalizeJid(to: string): string {
    if (to.includes('@')) return to;
    return `${to}@s.whatsapp.net`;
  }
}
