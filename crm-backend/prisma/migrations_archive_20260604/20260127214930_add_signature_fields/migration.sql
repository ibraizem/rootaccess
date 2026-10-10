-- AlterTable
ALTER TABLE "ChecklistItem" ADD COLUMN     "documentTemplatePath" TEXT,
ADD COLUMN     "requiresSignature" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "ResultUnitChecklistItem" ADD COLUMN     "externalSignatureId" TEXT,
ADD COLUMN     "requiresSignature" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "signatureData" TEXT,
ADD COLUMN     "signatureProvider" TEXT,
ADD COLUMN     "signedAt" TIMESTAMP(3),
ADD COLUMN     "signedByIp" TEXT,
ADD COLUMN     "signedByName" TEXT;

-- CreateTable
CREATE TABLE "SignatureProvider" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "apiKey" TEXT,
    "apiSecret" TEXT,
    "webhookUrl" TEXT,
    "sandbox" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SignatureProvider_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SignatureProvider_workspaceId_provider_key" ON "SignatureProvider"("workspaceId", "provider");
