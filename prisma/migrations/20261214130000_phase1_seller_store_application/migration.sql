-- Phase 1: seller store profile + seller application flow.
-- The specialty placeholder (healthcare leftover) is no longer part of this project.

-- AlterTable
ALTER TABLE "seller" ADD COLUMN     "banner" TEXT,
ADD COLUMN     "commissionRate" DOUBLE PRECISION NOT NULL DEFAULT 10,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "logo" TEXT,
ADD COLUMN     "minOrderAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "slug" TEXT,
ADD COLUMN     "vacationMode" BOOLEAN NOT NULL DEFAULT false;

-- DropTable
DROP TABLE "specialty";

-- CreateTable
CREATE TABLE "seller_application" (
    "id" TEXT NOT NULL,
    "storeName" TEXT NOT NULL,
    "description" TEXT,
    "contactNumber" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "registrationNumber" TEXT,
    "nidNumber" TEXT,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "adminNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userId" TEXT NOT NULL,
    "reviewedById" TEXT,

    CONSTRAINT "seller_application_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "seller_application_userId_idx" ON "seller_application"("userId");

-- CreateIndex
CREATE INDEX "seller_application_status_idx" ON "seller_application"("status");

-- CreateIndex
CREATE UNIQUE INDEX "seller_slug_key" ON "seller"("slug");

-- AddForeignKey
ALTER TABLE "seller_application" ADD CONSTRAINT "seller_application_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_application" ADD CONSTRAINT "seller_application_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
