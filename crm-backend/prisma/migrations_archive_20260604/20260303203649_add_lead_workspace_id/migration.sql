-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "workspaceId" TEXT NOT NULL DEFAULT 'default-workspace';

-- CreateIndex
CREATE INDEX "Lead_workspaceId_idx" ON "Lead"("workspaceId");
