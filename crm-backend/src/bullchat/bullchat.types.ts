export interface BullChatConfig {
  workspaceId: string;
  /** Baileys auth state directory (default: .baileys-auth/) */
  authDir?: string;
  /** Phone number for display */
  phoneNumber?: string;
  /** Auto-reconnect on disconnect */
  autoReconnect?: boolean;
}

export interface BullChatStatus {
  connected: boolean;
  wsAddress?: string;
  phoneNumber?: string;
  pairingCode?: string;
  lastError?: string;
}

export interface IncomingWhatsAppMessage {
  from: string;
  text?: string;
  audioBuffer?: Buffer;
  audioMimetype?: string;
  timestamp: number;
  pushName?: string;
}
