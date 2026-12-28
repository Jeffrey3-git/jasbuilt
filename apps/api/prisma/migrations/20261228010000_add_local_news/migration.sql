-- AlterTable
ALTER TABLE "NewsStory" ADD COLUMN "isLocal" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "submittedById" TEXT;

-- AddForeignKey
ALTER TABLE "NewsStory" ADD CONSTRAINT "NewsStory_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
