-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN "invitationToken" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Appointment_invitationToken_key" ON "Appointment"("invitationToken");
