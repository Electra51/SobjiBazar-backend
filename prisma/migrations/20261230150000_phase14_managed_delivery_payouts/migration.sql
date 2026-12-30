-- AlterEnum
ALTER TYPE "OrderStatus" ADD VALUE 'PARTIALLY_DELIVERED';
ALTER TYPE "OrderStatus" ADD VALUE 'PARTIALLY_CANCELLED';

-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('PENDING', 'ELIGIBLE', 'PAID');

-- AlterTable
ALTER TABLE "seller_order"
ADD COLUMN "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN "paymentCollectedAt" TIMESTAMP(3),
ADD COLUMN "settlementStatus" "SettlementStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN "payoutId" TEXT;

-- CreateTable
CREATE TABLE "seller_payout" (
    "id" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'MANUAL',
    "reference" TEXT,
    "note" TEXT,
    "paidByUserId" TEXT,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seller_payout_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "seller_order_settlementStatus_idx" ON "seller_order"("settlementStatus");
CREATE INDEX "seller_order_payoutId_idx" ON "seller_order"("payoutId");
CREATE INDEX "seller_payout_sellerId_idx" ON "seller_payout"("sellerId");
CREATE INDEX "seller_payout_paidAt_idx" ON "seller_payout"("paidAt");

-- AddForeignKey
ALTER TABLE "seller_order" ADD CONSTRAINT "seller_order_payoutId_fkey" FOREIGN KEY ("payoutId") REFERENCES "seller_payout"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "seller_payout" ADD CONSTRAINT "seller_payout_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "seller"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill already delivered seller orders as collected and eligible for payout
UPDATE "seller_order"
SET "paymentStatus" = 'PAID',
    "paymentCollectedAt" = COALESCE("updatedAt", CURRENT_TIMESTAMP),
    "settlementStatus" = 'ELIGIBLE'
WHERE "status" = 'DELIVERED';
