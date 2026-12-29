-- CreateEnum
CREATE TYPE "ProductEventType" AS ENUM ('VIEW', 'CART_ADD', 'WISHLIST_ADD');

-- CreateTable
CREATE TABLE "product_event" (
    "id" TEXT NOT NULL,
    "type" "ProductEventType" NOT NULL,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "productId" TEXT,

    CONSTRAINT "product_event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "product_event_productId_type_createdAt_idx" ON "product_event"("productId", "type", "createdAt");

-- CreateIndex
CREATE INDEX "product_event_type_createdAt_idx" ON "product_event"("type", "createdAt");

-- AddForeignKey
ALTER TABLE "product_event" ADD CONSTRAINT "product_event_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
