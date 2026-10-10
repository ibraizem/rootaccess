-- AlterTable
ALTER TABLE "ResultUnitChecklistItem" ADD COLUMN     "documentName" TEXT,
ADD COLUMN     "documentPath" TEXT,
ADD COLUMN     "documentType" TEXT,
ADD COLUMN     "documentUploadedAt" TIMESTAMP(3);
