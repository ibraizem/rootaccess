-- AlterTable
ALTER TABLE "ChatRoom" ADD COLUMN     "archived" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "ChatRoom_archived_idx" ON "ChatRoom"("archived");
