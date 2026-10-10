-- CreateEnum
CREATE TYPE "BlueprintTool" AS ENUM ('CLICK_TO_CALL', 'SMS', 'WHATSAPP', 'CALENDAR', 'VIDEO_MEETING', 'ELECTRONIC_SIGNATURE', 'AI_ANALYSIS', 'AI_TRANSCRIPT', 'FILE_UPLOAD', 'IMPORT_EXPORT');

-- CreateEnum
CREATE TYPE "BillingFrequency" AS ENUM ('WEEKLY', 'MONTHLY', 'ON_DEMAND');

-- DropForeignKey
ALTER TABLE "ResultUnit" DROP CONSTRAINT "ResultUnit_orderId_fkey";

-- AlterTable
ALTER TABLE "ActionLog" ADD COLUMN     "processId" TEXT;

-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN     "processId" TEXT;

-- AlterTable
ALTER TABLE "DomainEvent" ADD COLUMN     "actorId" TEXT,
ADD COLUMN     "actorRole" TEXT;

-- AlterTable
ALTER TABLE "EmailTemplate" ADD COLUMN     "processId" TEXT;

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "processId" TEXT;

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "processId" TEXT;

-- AlterTable
ALTER TABLE "ResultUnit" ADD COLUMN     "createdBy" TEXT;

-- CreateTable
CREATE TABLE "ProcessBlueprint" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "authorId" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProcessBlueprint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FileAnalysisCache" (
    "id" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FileAnalysisCache_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MeetingSession" (
    "id" TEXT NOT NULL,
    "roomName" TEXT NOT NULL,
    "roomSid" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "startTime" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endTime" TIMESTAMP(3),
    "duration" INTEGER,
    "leadId" TEXT,
    "orderId" TEXT,
    "appointmentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MeetingSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProcessBlueprint_authorId_idx" ON "ProcessBlueprint"("authorId");

-- CreateIndex
CREATE INDEX "ProcessBlueprint_isPublic_idx" ON "ProcessBlueprint"("isPublic");

-- CreateIndex
CREATE UNIQUE INDEX "FileAnalysisCache_hash_key" ON "FileAnalysisCache"("hash");

-- CreateIndex
CREATE INDEX "FileAnalysisCache_hash_idx" ON "FileAnalysisCache"("hash");

-- CreateIndex
CREATE UNIQUE INDEX "MeetingSession_roomName_key" ON "MeetingSession"("roomName");

-- CreateIndex
CREATE UNIQUE INDEX "MeetingSession_appointmentId_key" ON "MeetingSession"("appointmentId");

-- CreateIndex
CREATE INDEX "MeetingSession_roomName_idx" ON "MeetingSession"("roomName");

-- CreateIndex
CREATE INDEX "MeetingSession_roomSid_idx" ON "MeetingSession"("roomSid");

-- CreateIndex
CREATE INDEX "DomainEvent_actorId_idx" ON "DomainEvent"("actorId");

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailTemplate" ADD CONSTRAINT "EmailTemplate_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResultUnit" ADD CONSTRAINT "ResultUnit_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActionLog" ADD CONSTRAINT "ActionLog_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeetingSession" ADD CONSTRAINT "MeetingSession_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeetingSession" ADD CONSTRAINT "MeetingSession_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeetingSession" ADD CONSTRAINT "MeetingSession_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
