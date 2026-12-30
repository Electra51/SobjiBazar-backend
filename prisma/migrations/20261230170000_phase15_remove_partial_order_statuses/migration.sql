-- Recreate OrderStatus enum without PARTIALLY_DELIVERED / PARTIALLY_CANCELLED
-- (no rows currently use these values; migrate defensively if any exist).
UPDATE "order" SET "status" = 'DELIVERED' WHERE "status" = 'PARTIALLY_DELIVERED';
UPDATE "order" SET "status" = 'PACKING' WHERE "status" = 'PARTIALLY_CANCELLED';

CREATE TYPE "OrderStatus_new" AS ENUM ('PLACED', 'CONFIRMED', 'PACKING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED', 'CANCELLED');

ALTER TABLE "order" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "order" ALTER COLUMN "status" TYPE "OrderStatus_new" USING ("status"::text::"OrderStatus_new");
ALTER TABLE "order" ALTER COLUMN "status" SET DEFAULT 'PLACED';

DROP TYPE "OrderStatus";
ALTER TYPE "OrderStatus_new" RENAME TO "OrderStatus";
