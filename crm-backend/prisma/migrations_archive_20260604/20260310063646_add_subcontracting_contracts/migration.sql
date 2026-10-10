-- AlterTable
ALTER TABLE "UserAssignment" ADD COLUMN     "contractId" TEXT;

-- CreateTable
CREATE TABLE "SubcontractingContract" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "clientWorkspaceId" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "userQuota" INTEGER NOT NULL DEFAULT 1,
    "pricePerUR" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubcontractingContract_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SubcontractingContract_clientWorkspaceId_idx" ON "SubcontractingContract"("clientWorkspaceId");

-- CreateIndex
CREATE INDEX "UserAssignment_contractId_idx" ON "UserAssignment"("contractId");

-- AddForeignKey
ALTER TABLE "UserAssignment" ADD CONSTRAINT "UserAssignment_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "SubcontractingContract"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubcontractingContract" ADD CONSTRAINT "SubcontractingContract_clientWorkspaceId_fkey" FOREIGN KEY ("clientWorkspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
