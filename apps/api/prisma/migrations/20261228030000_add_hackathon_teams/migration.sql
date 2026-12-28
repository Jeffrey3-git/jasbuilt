-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'TEAM_REQUEST';
ALTER TYPE "NotificationType" ADD VALUE 'TEAM_ACCEPTED';

-- AlterTable
ALTER TABLE "Report" ADD COLUMN     "teamPostId" TEXT,
ADD COLUMN     "teamRequestId" TEXT;

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "teamRequestId" TEXT;

-- CreateTable
CREATE TABLE "TeamPost" (
    "id" TEXT NOT NULL,
    "brings" TEXT[],
    "needs" TEXT[],
    "note" TEXT,
    "open" BOOLEAN NOT NULL DEFAULT true,
    "hiddenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userId" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,

    CONSTRAINT "TeamPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamRequest" (
    "id" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" "JoinRequestStatus" NOT NULL DEFAULT 'PENDING',
    "hiddenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userId" TEXT NOT NULL,
    "teamPostId" TEXT NOT NULL,

    CONSTRAINT "TeamRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TeamPost_opportunityId_open_idx" ON "TeamPost"("opportunityId", "open");

-- CreateIndex
CREATE UNIQUE INDEX "TeamPost_userId_opportunityId_key" ON "TeamPost"("userId", "opportunityId");

-- CreateIndex
CREATE INDEX "TeamRequest_teamPostId_status_idx" ON "TeamRequest"("teamPostId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "TeamRequest_userId_teamPostId_key" ON "TeamRequest"("userId", "teamPostId");

-- CreateIndex
CREATE UNIQUE INDEX "Report_reporterId_teamPostId_key" ON "Report"("reporterId", "teamPostId");

-- CreateIndex
CREATE UNIQUE INDEX "Report_reporterId_teamRequestId_key" ON "Report"("reporterId", "teamRequestId");

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_teamPostId_fkey" FOREIGN KEY ("teamPostId") REFERENCES "TeamPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_teamRequestId_fkey" FOREIGN KEY ("teamRequestId") REFERENCES "TeamRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_teamRequestId_fkey" FOREIGN KEY ("teamRequestId") REFERENCES "TeamRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamPost" ADD CONSTRAINT "TeamPost_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamPost" ADD CONSTRAINT "TeamPost_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "Opportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamRequest" ADD CONSTRAINT "TeamRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamRequest" ADD CONSTRAINT "TeamRequest_teamPostId_fkey" FOREIGN KEY ("teamPostId") REFERENCES "TeamPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

