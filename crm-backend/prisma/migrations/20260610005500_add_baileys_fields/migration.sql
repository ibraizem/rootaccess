-- AlterTable: add Baileys auth fields + make Cloud API fields optional
ALTER TABLE "WhatsAppConfig"
  ADD COLUMN     "authDir"          TEXT    NOT NULL DEFAULT '.baileys-auth/',
  ADD COLUMN     "connectionStatus" TEXT    NOT NULL DEFAULT 'disconnected',
  ADD COLUMN     "lastConnectedAt"  TIMESTAMP(3),
  ALTER COLUMN   "accessToken"      DROP NOT NULL,
  ALTER COLUMN   "phoneNumberId"    DROP NOT NULL;
