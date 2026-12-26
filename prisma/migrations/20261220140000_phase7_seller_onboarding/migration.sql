-- AlterTable
ALTER TABLE "seller_application" ADD COLUMN     "logo" TEXT,
ADD COLUMN     "storeCategoryId" TEXT;

-- CreateIndex
CREATE INDEX "seller_application_storeCategoryId_idx" ON "seller_application"("storeCategoryId");

-- AddForeignKey
ALTER TABLE "seller_application" ADD CONSTRAINT "seller_application_storeCategoryId_fkey" FOREIGN KEY ("storeCategoryId") REFERENCES "category"("id") ON DELETE SET NULL ON UPDATE CASCADE;
