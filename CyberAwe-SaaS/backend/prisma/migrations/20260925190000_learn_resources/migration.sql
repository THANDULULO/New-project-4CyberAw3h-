-- CreateEnum
CREATE TYPE "LearnResourceKind" AS ENUM ('PDF', 'SLIDES', 'LINK');

-- CreateTable
CREATE TABLE "LearnResource" (
    "id" TEXT NOT NULL,
    "folderId" TEXT NOT NULL,
    "kind" "LearnResourceKind" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "url" TEXT NOT NULL,
    "fileName" TEXT,
    "fileSize" INTEGER,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LearnResource_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LearnResource_folderId_idx" ON "LearnResource"("folderId");

-- AddForeignKey
ALTER TABLE "LearnResource" ADD CONSTRAINT "LearnResource_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "LearnFolder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

