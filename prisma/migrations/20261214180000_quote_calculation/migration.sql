-- AlterTable
ALTER TABLE "Submission" ADD COLUMN "mode" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Submission" ADD COLUMN "measurementJson" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "Submission" ADD COLUMN "answersJson" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "Submission" ADD COLUMN "summaryJson" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "Submission" ADD COLUMN "linesJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Submission" ADD COLUMN "marginPercent" REAL NOT NULL DEFAULT 0;
ALTER TABLE "Submission" ADD COLUMN "pretaxCents" INTEGER;

-- AlterTable
ALTER TABLE "CompanySettings" ADD COLUMN "pricingJson" TEXT NOT NULL DEFAULT '';
