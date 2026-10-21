/*
  Warnings:

  - You are about to drop the column `thresholdUsed` on the `Certificate` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Certificate" DROP COLUMN "thresholdUsed",
ADD COLUMN     "departmentRankAtIssue" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "topNPerDepartment" INTEGER NOT NULL DEFAULT 10;
