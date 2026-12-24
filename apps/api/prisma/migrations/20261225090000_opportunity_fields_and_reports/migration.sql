-- AlterEnum
ALTER TYPE "ReportReason" ADD VALUE 'SCAM';

-- AlterTable
ALTER TABLE "Report" ADD COLUMN     "opportunityId" TEXT;

-- AlterTable
ALTER TABLE "Opportunity" ADD COLUMN     "field" TEXT NOT NULL DEFAULT 'Any field';

-- CreateIndex
CREATE UNIQUE INDEX "Report_reporterId_opportunityId_key" ON "Report"("reporterId", "opportunityId");

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "Opportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

