-- AlterTable
ALTER TABLE "ResultUnitChecklistItem" ADD COLUMN     "validatedAt" TIMESTAMP(3),
ADD COLUMN     "validatedByUserId" TEXT;

-- AddForeignKey
ALTER TABLE "ResultUnitChecklistItem" ADD CONSTRAINT "ResultUnitChecklistItem_validatedByUserId_fkey" FOREIGN KEY ("validatedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
