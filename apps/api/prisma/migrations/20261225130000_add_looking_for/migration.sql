-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "lookingFor" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "lookingNote" TEXT;

