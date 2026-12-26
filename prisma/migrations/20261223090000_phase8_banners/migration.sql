-- CreateEnum
CREATE TYPE "BannerType" AS ENUM ('HERO_SLIDE', 'PROMO_CARD');

-- CreateTable
CREATE TABLE "banner" (
    "id" TEXT NOT NULL,
    "type" "BannerType" NOT NULL,
    "theme" TEXT NOT NULL DEFAULT 'light',
    "badge" TEXT,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "description" TEXT,
    "image" TEXT NOT NULL,
    "href" TEXT NOT NULL DEFAULT '/shop',
    "ctaLabel" TEXT NOT NULL DEFAULT 'Shop Now',
    "priceLabel" TEXT,
    "price" DOUBLE PRECISION,
    "discountText" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "banner_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "banner_type_isActive_sortOrder_idx" ON "banner"("type", "isActive", "sortOrder");
