-- AlterTable
ALTER TABLE "Campaign" ADD COLUMN     "workspaceId" TEXT NOT NULL DEFAULT 'default-workspace';

-- CreateIndex
CREATE INDEX "Campaign_workspaceId_idx" ON "Campaign"("workspaceId");
