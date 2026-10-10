-- DropForeignKey
ALTER TABLE "Task" DROP CONSTRAINT "Task_resultUnitId_fkey";

-- AlterTable
ALTER TABLE "SLARecord" ALTER COLUMN "resultUnitId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Task" ALTER COLUMN "resultUnitId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_resultUnitId_fkey" FOREIGN KEY ("resultUnitId") REFERENCES "ResultUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;
