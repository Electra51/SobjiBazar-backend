-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('PERCENTAGE', 'FIXED');

-- CreateEnum
CREATE TYPE "OfferStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'WEEKLY_DISCOUNT';

-- AlterTable
ALTER TABLE "order_item" ADD COLUMN     "discountAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "originalPrice" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "weekly_discount" (
    "id" TEXT NOT NULL,
    "discountType" "DiscountType" NOT NULL,
    "discountValue" DOUBLE PRECISION NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "status" "OfferStatus" NOT NULL DEFAULT 'PENDING',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "rejectionReason" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "productId" TEXT NOT NULL,
    "sellerId" TEXT,
    "requestedById" TEXT,
    "reviewedById" TEXT,

    CONSTRAINT "weekly_discount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "weekly_discount_productId_idx" ON "weekly_discount"("productId");

-- CreateIndex
CREATE INDEX "weekly_discount_sellerId_idx" ON "weekly_discount"("sellerId");

-- CreateIndex
CREATE INDEX "weekly_discount_status_isActive_startAt_endAt_idx" ON "weekly_discount"("status", "isActive", "startAt", "endAt");

-- AddForeignKey
ALTER TABLE "weekly_discount" ADD CONSTRAINT "weekly_discount_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weekly_discount" ADD CONSTRAINT "weekly_discount_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "seller"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weekly_discount" ADD CONSTRAINT "weekly_discount_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weekly_discount" ADD CONSTRAINT "weekly_discount_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
