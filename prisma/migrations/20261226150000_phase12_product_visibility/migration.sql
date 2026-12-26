-- AlterTable
ALTER TABLE "product" ADD COLUMN     "isHiddenByAdmin" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "product_isHiddenByAdmin_idx" ON "product"("isHiddenByAdmin");
