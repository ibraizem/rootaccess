-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "trainingDate" TIMESTAMP(3),
ADD COLUMN     "trainingStatus" TEXT,
ADD COLUMN     "trainingTrainerId" TEXT;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_trainingTrainerId_fkey" FOREIGN KEY ("trainingTrainerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
