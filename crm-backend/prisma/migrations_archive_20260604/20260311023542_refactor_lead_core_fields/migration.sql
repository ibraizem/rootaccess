/*
  Warnings:

  - You are about to drop the column `afterSalesTime` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `avgLeadTime` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `companySeniority` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `currentClients` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `dynamism` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `emergencyInterventions` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `experienceTime` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `expressionCapacity` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `interviewDate` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `interviewNotes` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `interviewedBy` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `materialSuppliers` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `motivation` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `noteET` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `qualifications` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `rates` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `recruiterFeeling` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `rejectionComment` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `rejectionReason` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `subcontracting` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `trainingDate` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `trainingDuration` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `trainingStatus` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `value` on the `Lead` table. All the data in the column will be lost.
  - You are about to drop the column `workType` on the `Lead` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Communication" ALTER COLUMN "workspaceId" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Lead" DROP COLUMN "afterSalesTime",
DROP COLUMN "avgLeadTime",
DROP COLUMN "companySeniority",
DROP COLUMN "currentClients",
DROP COLUMN "dynamism",
DROP COLUMN "emergencyInterventions",
DROP COLUMN "experienceTime",
DROP COLUMN "expressionCapacity",
DROP COLUMN "interviewDate",
DROP COLUMN "interviewNotes",
DROP COLUMN "interviewedBy",
DROP COLUMN "materialSuppliers",
DROP COLUMN "motivation",
DROP COLUMN "noteET",
DROP COLUMN "qualifications",
DROP COLUMN "rates",
DROP COLUMN "recruiterFeeling",
DROP COLUMN "rejectionComment",
DROP COLUMN "rejectionReason",
DROP COLUMN "subcontracting",
DROP COLUMN "trainingDate",
DROP COLUMN "trainingDuration",
DROP COLUMN "trainingStatus",
DROP COLUMN "value",
DROP COLUMN "workType",
ADD COLUMN     "address" TEXT,
ADD COLUMN     "department" TEXT,
ADD COLUMN     "siret" TEXT,
ALTER COLUMN "workspaceId" DROP DEFAULT;
