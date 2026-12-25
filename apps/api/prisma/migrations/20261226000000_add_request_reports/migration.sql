-- AlterTable
ALTER TABLE "Report" ADD COLUMN     "joinRequestId" TEXT;

-- AlterTable
ALTER TABLE "JoinRequest" ADD COLUMN     "hiddenAt" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "Report_reporterId_joinRequestId_key" ON "Report"("reporterId", "joinRequestId");

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_joinRequestId_fkey" FOREIGN KEY ("joinRequestId") REFERENCES "JoinRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

