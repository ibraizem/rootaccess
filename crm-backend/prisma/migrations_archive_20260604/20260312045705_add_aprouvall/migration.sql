-- CreateEnum
CREATE TYPE "GlobalComplianceStatus" AS ENUM ('ACTIVE', 'PENDING', 'BLOCKED');

-- CreateEnum
CREATE TYPE "DocumentVerificationStatus" AS ENUM ('UNVERIFIED', 'VALIDATED_API', 'VALIDATED_HUMAN', 'REJECTED');

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "complianceStatus" "GlobalComplianceStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "solvencyStatus" TEXT,
ADD COLUMN     "urssafSecurityCode" TEXT;

-- AlterTable
ALTER TABLE "ResultUnitChecklistItem" ADD COLUMN     "validUntil" TIMESTAMP(3),
ADD COLUMN     "verificationStatus" "DocumentVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED';
