-- CreateTable
CREATE TABLE "FlashMeet" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "startTime" TIMESTAMP(3) NOT NULL,
    "duration" INTEGER NOT NULL,
    "organizerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FlashMeet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_FlashMeetParticipants" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL
);

-- CreateIndex
CREATE INDEX "FlashMeet_organizerId_idx" ON "FlashMeet"("organizerId");

-- CreateIndex
CREATE INDEX "FlashMeet_startTime_idx" ON "FlashMeet"("startTime");

-- CreateIndex
CREATE UNIQUE INDEX "_FlashMeetParticipants_AB_unique" ON "_FlashMeetParticipants"("A", "B");

-- CreateIndex
CREATE INDEX "_FlashMeetParticipants_B_index" ON "_FlashMeetParticipants"("B");

-- AddForeignKey
ALTER TABLE "FlashMeet" ADD CONSTRAINT "FlashMeet_organizerId_fkey" FOREIGN KEY ("organizerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_FlashMeetParticipants" ADD CONSTRAINT "_FlashMeetParticipants_A_fkey" FOREIGN KEY ("A") REFERENCES "FlashMeet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_FlashMeetParticipants" ADD CONSTRAINT "_FlashMeetParticipants_B_fkey" FOREIGN KEY ("B") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
