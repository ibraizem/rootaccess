-- DropForeignKey
ALTER TABLE "InvoiceLine" DROP CONSTRAINT "InvoiceLine_taskId_fkey";

-- DropForeignKey
ALTER TABLE "ResultUnitTask" DROP CONSTRAINT "ResultUnitTask_taskId_fkey";

-- AddForeignKey
ALTER TABLE "ResultUnitTask" ADD CONSTRAINT "ResultUnitTask_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceLine" ADD CONSTRAINT "InvoiceLine_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;
