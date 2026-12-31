-- AlterTable
ALTER TABLE "user" ADD COLUMN "isSellerApplicant" BOOLEAN NOT NULL DEFAULT false;

-- Backfill existing seller accounts and seller applicants
UPDATE "user"
SET "isSellerApplicant" = true
WHERE "role" = 'SELLER'
   OR "id" IN (SELECT "userId" FROM "seller_application")
   OR "id" IN (SELECT "userId" FROM "seller" WHERE "userId" IS NOT NULL);
