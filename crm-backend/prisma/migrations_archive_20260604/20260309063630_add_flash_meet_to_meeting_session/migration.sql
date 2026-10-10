/*
  Warnings:

  - A unique constraint covering the columns `[flashMeetId]` on the table `MeetingSession` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "MeetingSession" ADD COLUMN     "flashMeetId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "MeetingSession_flashMeetId_key" ON "MeetingSession"("flashMeetId");

-- AddForeignKey
ALTER TABLE "MeetingSession" ADD CONSTRAINT "MeetingSession_flashMeetId_fkey" FOREIGN KEY ("flashMeetId") REFERENCES "FlashMeet"("id") ON DELETE SET NULL ON UPDATE CASCADE;
