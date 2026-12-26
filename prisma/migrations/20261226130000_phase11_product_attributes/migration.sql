-- CreateEnum
CREATE TYPE "StorageType" AS ENUM ('AMBIENT', 'CHILLED', 'FROZEN');

-- CreateEnum
CREATE TYPE "DietaryType" AS ENUM ('VEG', 'NON_VEG', 'EGG');

-- AlterTable
ALTER TABLE "product" ADD COLUMN     "brand" TEXT,
ADD COLUMN     "lowStockThreshold" INTEGER NOT NULL DEFAULT 5,
ADD COLUMN     "storageType" "StorageType",
ADD COLUMN     "storageTemperature" TEXT,
ADD COLUMN     "expiryDate" TIMESTAMP(3),
ADD COLUMN     "cutType" TEXT,
ADD COLUMN     "sourceFarm" TEXT,
ADD COLUMN     "dietaryType" "DietaryType",
ADD COLUMN     "isHalal" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "ingredients" TEXT,
ADD COLUMN     "allergenInfo" TEXT,
ADD COLUMN     "nutritionInfo" TEXT,
ADD COLUMN     "volume" TEXT,
ADD COLUMN     "sugarContent" TEXT,
ADD COLUMN     "fragrance" TEXT,
ADD COLUMN     "safetyWarning" TEXT,
ADD COLUMN     "returnPolicy" TEXT;
