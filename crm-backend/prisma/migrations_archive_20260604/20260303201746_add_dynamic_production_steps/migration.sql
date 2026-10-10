-- AlterTable
ALTER TABLE "Process" ADD COLUMN     "productionSteps" JSONB,
ADD COLUMN     "stage1Name" TEXT NOT NULL DEFAULT 'Prospection',
ADD COLUMN     "stage2Name" TEXT NOT NULL DEFAULT 'Qualification';
