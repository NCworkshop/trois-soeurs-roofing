-- Existing rows stay intact. false means the introductory tutorial has not been seen yet.
ALTER TABLE "CompanySettings" ADD COLUMN "introTutorialSeen" BOOLEAN NOT NULL DEFAULT false;
