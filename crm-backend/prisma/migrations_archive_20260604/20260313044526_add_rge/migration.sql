-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "certifications" JSONB,
ADD COLUMN     "isRge" BOOLEAN NOT NULL DEFAULT false;
