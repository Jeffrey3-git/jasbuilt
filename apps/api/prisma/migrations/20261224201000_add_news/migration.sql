-- CreateEnum
CREATE TYPE "NewsStatus" AS ENUM ('PENDING', 'PUBLISHED', 'SKIPPED');

-- CreateTable
CREATE TABLE "NewsStory" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "status" "NewsStatus" NOT NULL DEFAULT 'PENDING',
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NewsStory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NewsStory_url_key" ON "NewsStory"("url");

-- CreateIndex
CREATE INDEX "NewsStory_status_publishedAt_idx" ON "NewsStory"("status", "publishedAt" DESC);

