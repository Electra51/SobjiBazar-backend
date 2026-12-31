ALTER TABLE "category" ADD COLUMN "nameBn" TEXT, ADD COLUMN "descriptionBn" TEXT;
ALTER TABLE "product" ADD COLUMN "nameBn" TEXT, ADD COLUMN "descriptionBn" TEXT;
ALTER TABLE "banner"
  ADD COLUMN "badgeBn" TEXT,
  ADD COLUMN "titleBn" TEXT,
  ADD COLUMN "subtitleBn" TEXT,
  ADD COLUMN "descriptionBn" TEXT,
  ADD COLUMN "ctaLabelBn" TEXT,
  ADD COLUMN "discountTextBn" TEXT;
ALTER TABLE "order_item" ADD COLUMN "productNameBn" TEXT;

-- Backfill Bangla names for existing categories
UPDATE "category" SET "nameBn" = 'রান্নার প্রয়োজনীয়তা' WHERE "name" = 'Cooking Essentials';
UPDATE "category" SET "nameBn" = 'দুধ ও ডিম' WHERE "name" = 'Dairy & Eggs';
UPDATE "category" SET "nameBn" = 'তাজা সবজি' WHERE "name" = 'Fresh Vegetables';
UPDATE "category" SET "nameBn" = 'ফ্রোজেন খাবার' WHERE "name" = 'Frozen Foods';
UPDATE "category" SET "nameBn" = 'গৃহস্থালি ও পরিষ্কার-পরিচ্ছন্নতা' WHERE "name" = 'Household & Cleaning';
UPDATE "category" SET "nameBn" = 'চাল, ডাল ও ডালজাতীয়' WHERE "name" = 'Rice, Dal & Pulses';
UPDATE "category" SET "nameBn" = 'মশলা ও মসলা' WHERE "name" = 'Spices & Masala';
UPDATE "category" SET "nameBn" = 'তাজা ফল' WHERE "name" = 'Fresh Fruits';
UPDATE "category" SET "nameBn" = 'মাংস ও মাছ' WHERE "name" = 'Meat & Fish';
UPDATE "category" SET "nameBn" = 'পানীয়' WHERE "name" = 'Beverages';

-- Backfill Bangla titles for existing banners
UPDATE "banner" SET "titleBn" = 'খামারের তাজা বাজার', "ctaLabelBn" = 'এখনই কিনুন' WHERE "title" = 'Farm Fresh';
UPDATE "banner" SET "titleBn" = 'সহজে বাজার', "ctaLabelBn" = 'এখনই কিনুন' WHERE "title" = 'Grocery Made Easy';
UPDATE "banner" SET "titleBn" = 'তাজা অর্গানিক', "ctaLabelBn" = 'এখনই কিনুন' WHERE "title" = 'Fresh Organic';
UPDATE "banner" SET "titleBn" = 'কোমল পানীয়', "ctaLabelBn" = 'এখনই কিনুন' WHERE "title" = 'Soft Drinks';
UPDATE "banner" SET "titleBn" = 'সুস্থ জীবনযাপন', "ctaLabelBn" = 'এখনই কিনুন' WHERE "title" = 'Healthy Living';
UPDATE "banner" SET "titleBn" = 'দুগ্ধজাত পণ্য', "ctaLabelBn" = 'এখনই কিনুন' WHERE "title" = 'Dairy Products';
UPDATE "banner" SET "titleBn" = 'তাজা ফল', "ctaLabelBn" = 'এখনই কিনুন' WHERE "title" = 'Fresh Fruits';
