/*
  Warnings:

  - The values [INCOMPLETE,COMPLETE] on the enum `ResultUnitStatus` will be removed. If these variants are still used in the database, this will fail.
  - You are about to drop the column `invoiceLineId` on the `ResultUnit` table. All the data in the column will be lost.
  - You are about to drop the `ResultUnitTask` table. If the table is not empty, all the data it contains will be lost.
  - Added the required column `resultUnitId` to the `Invoice` table without a default value. This is not possible if the table is not empty.
  - Added the required column `resultUnitId` to the `InvoiceLine` table without a default value. This is not possible if the table is not empty.
  - Added the required column `resultUnitId` to the `SLARecord` table without a default value. This is not possible if the table is not empty.
  - Added the required column `resultUnitId` to the `Task` table without a default value. This is not possible if the table is not empty.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "ResultUnitStatus_new" AS ENUM ('DRAFT', 'IN_PROGRESS', 'SUBMITTED', 'VALIDATED', 'REJECTED', 'CANCELLED');
ALTER TABLE "ResultUnit" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "ResultUnit" ALTER COLUMN "status" TYPE "ResultUnitStatus_new" USING ("status"::text::"ResultUnitStatus_new");
ALTER TYPE "ResultUnitStatus" RENAME TO "ResultUnitStatus_old";
ALTER TYPE "ResultUnitStatus_new" RENAME TO "ResultUnitStatus";
DROP TYPE "ResultUnitStatus_old";
ALTER TABLE "ResultUnit" ALTER COLUMN "status" SET DEFAULT 'DRAFT';
COMMIT;

-- DropForeignKey
ALTER TABLE "ResultUnit" DROP CONSTRAINT "ResultUnit_invoiceLineId_fkey";

-- DropForeignKey
ALTER TABLE "ResultUnitTask" DROP CONSTRAINT "ResultUnitTask_resultUnitId_fkey";

-- DropForeignKey
ALTER TABLE "ResultUnitTask" DROP CONSTRAINT "ResultUnitTask_taskId_fkey";

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "resultUnitId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "InvoiceLine" ADD COLUMN     "resultUnitId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "ResultUnit" DROP COLUMN "invoiceLineId",
ALTER COLUMN "status" SET DEFAULT 'DRAFT';

-- AlterTable
ALTER TABLE "SLARecord" ADD COLUMN     "resultUnitId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "resultUnitId" TEXT NOT NULL;

-- DropTable
DROP TABLE "ResultUnitTask";

-- CreateTable
CREATE TABLE "DomainEvent" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "aggregateType" TEXT NOT NULL,
    "aggregateId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DomainEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DomainEvent_aggregateId_idx" ON "DomainEvent"("aggregateId");

-- CreateIndex
CREATE INDEX "DomainEvent_type_idx" ON "DomainEvent"("type");

-- CreateIndex
CREATE INDEX "DomainEvent_createdAt_idx" ON "DomainEvent"("createdAt");

-- CreateIndex
CREATE INDEX "Task_resultUnitId_idx" ON "Task"("resultUnitId");

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_resultUnitId_fkey" FOREIGN KEY ("resultUnitId") REFERENCES "ResultUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DomainEvent" ADD CONSTRAINT "DomainEvent_aggregateId_fkey" FOREIGN KEY ("aggregateId") REFERENCES "ResultUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SLARecord" ADD CONSTRAINT "SLARecord_resultUnitId_fkey" FOREIGN KEY ("resultUnitId") REFERENCES "ResultUnit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_resultUnitId_fkey" FOREIGN KEY ("resultUnitId") REFERENCES "ResultUnit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceLine" ADD CONSTRAINT "InvoiceLine_resultUnitId_fkey" FOREIGN KEY ("resultUnitId") REFERENCES "ResultUnit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
