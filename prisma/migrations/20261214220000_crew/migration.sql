-- Existing users become the patron. New columns have defaults, so no row is rewritten except the tutorial flag.
ALTER TABLE "User" ADD COLUMN "role" TEXT NOT NULL DEFAULT 'ADMIN';
ALTER TABLE "User" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "User" ADD COLUMN "hourlyCostCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN "introTutorialSeen" BOOLEAN NOT NULL DEFAULT false;

-- Copy the company-wide tutorial flag onto the accounts that already exist.
UPDATE "User"
SET "introTutorialSeen" = true
WHERE EXISTS (
  SELECT 1 FROM "CompanySettings"
  WHERE "id" = 'default' AND "introTutorialSeen" = true
);

-- Null means "use the soumission". Existing jobs keep that behaviour.
ALTER TABLE "Job" ADD COLUMN "contractCents" INTEGER;

-- A photo can belong to a work log. Old photos stay attached only to the job.
ALTER TABLE "JobPhoto" ADD COLUMN "workLogId" TEXT;
CREATE INDEX "JobPhoto_workLogId_idx" ON "JobPhoto"("workLogId");

CREATE TABLE "JobAssignment" (
    "jobId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "JobAssignment_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "JobAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    PRIMARY KEY ("jobId", "userId")
);

CREATE INDEX "JobAssignment_userId_idx" ON "JobAssignment"("userId");

CREATE TABLE "TimePunch" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL,
    "endedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TimePunch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TimePunch_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "TimePunch_userId_startedAt_idx" ON "TimePunch"("userId", "startedAt");
CREATE INDEX "TimePunch_jobId_idx" ON "TimePunch"("jobId");

CREATE TABLE "TimePunchAudit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "punchId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "beforeJson" TEXT NOT NULL,
    "afterJson" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TimePunchAudit_punchId_fkey" FOREIGN KEY ("punchId") REFERENCES "TimePunch" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TimePunchAudit_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "TimePunchAudit_punchId_idx" ON "TimePunchAudit"("punchId");

CREATE TABLE "WorkLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WorkLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "WorkLog_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "WorkLog_jobId_idx" ON "WorkLog"("jobId");

CREATE TABLE "UsedMaterial" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobId" TEXT NOT NULL,
    "workLogId" TEXT,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" REAL NOT NULL,
    "unit" TEXT NOT NULL DEFAULT '',
    "unitCostCents" INTEGER NOT NULL DEFAULT 0,
    "lineCode" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UsedMaterial_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "UsedMaterial_workLogId_fkey" FOREIGN KEY ("workLogId") REFERENCES "WorkLog" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "UsedMaterial_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "UsedMaterial_jobId_idx" ON "UsedMaterial"("jobId");
