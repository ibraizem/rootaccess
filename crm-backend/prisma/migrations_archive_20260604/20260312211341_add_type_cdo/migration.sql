-- CreateEnum
CREATE TYPE "ProcessType" AS ENUM ('RECRUITMENT', 'PROSPECTION');

-- AlterTable
ALTER TABLE "Process" ADD COLUMN     "type" "ProcessType" NOT NULL DEFAULT 'RECRUITMENT';

-- AlterTable
ALTER TABLE "ProcessBlueprint" ADD COLUMN     "type" "ProcessType" NOT NULL DEFAULT 'RECRUITMENT';
