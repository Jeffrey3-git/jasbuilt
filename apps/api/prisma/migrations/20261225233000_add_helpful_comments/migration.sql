-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'HELPFUL';

-- AlterTable
ALTER TABLE "Comment" ADD COLUMN     "helpfulAt" TIMESTAMP(3);

