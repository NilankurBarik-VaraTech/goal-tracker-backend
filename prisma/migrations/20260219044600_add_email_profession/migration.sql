-- AlterTable: add columns (email nullable initially, profession nullable)
ALTER TABLE "users" ADD COLUMN "email" TEXT,
ADD COLUMN "profession" TEXT;

-- Backfill: give every existing row a unique placeholder email
UPDATE "users" SET "email" = "username" || '@placeholder.local' WHERE "email" IS NULL;

-- Now make email required
ALTER TABLE "users" ALTER COLUMN "email" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
