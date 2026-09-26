-- AlterTable
ALTER TABLE "ContentModule" ADD COLUMN     "learnFolderId" TEXT;

-- CreateTable
CREATE TABLE "LearnFolder" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LearnFolder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LearnFolder_name_key" ON "LearnFolder"("name");

-- CreateIndex
CREATE INDEX "ContentModule_learnFolderId_idx" ON "ContentModule"("learnFolderId");

-- AddForeignKey
ALTER TABLE "ContentModule" ADD CONSTRAINT "ContentModule_learnFolderId_fkey" FOREIGN KEY ("learnFolderId") REFERENCES "LearnFolder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

