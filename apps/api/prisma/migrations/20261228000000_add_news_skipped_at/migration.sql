-- AlterTable
ALTER TABLE "NewsStory" ADD COLUMN "skippedAt" TIMESTAMP(3);

-- Stories skipped before this change get a full week from now
UPDATE "NewsStory" SET "skippedAt" = CURRENT_TIMESTAMP WHERE "status" = 'SKIPPED';
