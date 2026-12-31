import { Prisma } from "../../../generated/prisma/client.js";
import { deleteFileFromCloudinary } from "../../config/cloudinary.config.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../shared/AppError.js";
import {
  ICreateBannerPayload,
  IListAdminBannersQuery,
  IUpdateBannerPayload,
} from "./banner.interface.js";

const isCloudinaryUrl = (url?: string | null) =>
  Boolean(url && url.includes("res.cloudinary.com"));

const cleanupCloudinaryImage = async (url?: string | null) => {
  if (!url || !isCloudinaryUrl(url)) return;

  try {
    await deleteFileFromCloudinary(url);
  } catch (error) {
    console.error("Banner image cleanup failed", error);
  }
};

const normalizeOptional = (value?: string | null) => {
  if (value === undefined) return undefined;
  if (value === null) return null;

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const listPublicBanners = async () => {
  const banners = await prisma.banner.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  return {
    heroSlides: banners.filter((banner) => banner.type === "HERO_SLIDE"),
    promoCards: banners.filter((banner) => banner.type === "PROMO_CARD"),
  };
};

const listAdminBanners = async (query: IListAdminBannersQuery) => {
  const { type, isActive } = query;

  const where: Prisma.BannerWhereInput = {
    ...(type ? { type } : {}),
    ...(isActive !== undefined ? { isActive } : {}),
  };

  const items = await prisma.banner.findMany({
    where,
    orderBy: [{ type: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
  });

  return { items };
};

const createBanner = async (payload: ICreateBannerPayload) => {
  return prisma.banner.create({
    data: {
      type: payload.type,
      theme: payload.theme,
      badge: normalizeOptional(payload.badge),
      badgeBn: normalizeOptional(payload.badgeBn),
      title: payload.title,
      titleBn: normalizeOptional(payload.titleBn),
      subtitle: normalizeOptional(payload.subtitle),
      subtitleBn: normalizeOptional(payload.subtitleBn),
      description: normalizeOptional(payload.description),
      descriptionBn: normalizeOptional(payload.descriptionBn),
      image: payload.image,
      images: payload.images ?? [],
      href: payload.href,
      ctaLabel: payload.ctaLabel,
      ctaLabelBn: normalizeOptional(payload.ctaLabelBn),
      priceLabel: normalizeOptional(payload.priceLabel),
      price: payload.price ?? null,
      discountText: normalizeOptional(payload.discountText),
      discountTextBn: normalizeOptional(payload.discountTextBn),
      sortOrder: payload.sortOrder,
      isActive: payload.isActive,
    },
  });
};

const updateBanner = async (bannerId: string, payload: IUpdateBannerPayload) => {
  const existing = await prisma.banner.findUnique({
    where: { id: bannerId },
  });

  if (!existing) {
    throw new AppError(404, "Banner not found");
  }

  const data: Prisma.BannerUpdateInput = {};

  if (payload.type !== undefined) data.type = payload.type;
  if (payload.theme !== undefined) data.theme = payload.theme;
  if (payload.badge !== undefined) data.badge = normalizeOptional(payload.badge);
  if (payload.badgeBn !== undefined) {
    data.badgeBn = normalizeOptional(payload.badgeBn);
  }
  if (payload.title !== undefined) data.title = payload.title;
  if (payload.titleBn !== undefined) {
    data.titleBn = normalizeOptional(payload.titleBn);
  }
  if (payload.subtitle !== undefined) {
    data.subtitle = normalizeOptional(payload.subtitle);
  }
  if (payload.subtitleBn !== undefined) {
    data.subtitleBn = normalizeOptional(payload.subtitleBn);
  }
  if (payload.description !== undefined) {
    data.description = normalizeOptional(payload.description);
  }
  if (payload.descriptionBn !== undefined) {
    data.descriptionBn = normalizeOptional(payload.descriptionBn);
  }
  if (payload.image !== undefined) data.image = payload.image;
  if (payload.images !== undefined) data.images = payload.images;
  if (payload.href !== undefined) data.href = payload.href;
  if (payload.ctaLabel !== undefined) data.ctaLabel = payload.ctaLabel;
  if (payload.ctaLabelBn !== undefined) {
    data.ctaLabelBn = normalizeOptional(payload.ctaLabelBn);
  }
  if (payload.priceLabel !== undefined) {
    data.priceLabel = normalizeOptional(payload.priceLabel);
  }
  if (payload.price !== undefined) data.price = payload.price;
  if (payload.discountText !== undefined) {
    data.discountText = normalizeOptional(payload.discountText);
  }
  if (payload.discountTextBn !== undefined) {
    data.discountTextBn = normalizeOptional(payload.discountTextBn);
  }
  if (payload.sortOrder !== undefined) data.sortOrder = payload.sortOrder;
  if (payload.isActive !== undefined) data.isActive = payload.isActive;

  const updated = await prisma.banner.update({
    where: { id: bannerId },
    data,
  });

  if (
    payload.image !== undefined &&
    existing.image !== payload.image &&
    isCloudinaryUrl(existing.image)
  ) {
    await cleanupCloudinaryImage(existing.image);
  }

  return updated;
};

const deleteBanner = async (bannerId: string) => {
  const existing = await prisma.banner.findUnique({
    where: { id: bannerId },
  });

  if (!existing) {
    throw new AppError(404, "Banner not found");
  }

  await prisma.banner.delete({ where: { id: existing.id } });

  if (isCloudinaryUrl(existing.image)) {
    await cleanupCloudinaryImage(existing.image);
  }

  for (const image of existing.images ?? []) {
    if (image !== existing.image) {
      await cleanupCloudinaryImage(image);
    }
  }

  return { message: "Banner deleted successfully" };
};

export const BannerService = {
  listPublicBanners,
  listAdminBanners,
  createBanner,
  updateBanner,
  deleteBanner,
};
