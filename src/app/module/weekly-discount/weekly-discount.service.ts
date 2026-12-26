import { Prisma } from "../../../generated/prisma/client.js";
import {
  DiscountType,
  NotificationType,
  OfferStatus,
  ProductStatus,
} from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../shared/AppError.js";
import {
  createNotifications,
  sendNotificationEmail,
} from "../notification/notification.service.js";
import {
  ICreateWeeklyDiscountPayload,
  IListAdminWeeklyDiscountsQuery,
  IListMyWeeklyDiscountsQuery,
  IListPublicWeeklyDiscountsQuery,
  IUpdateWeeklyDiscountPayload,
} from "./weekly-discount.interface.js";
import {
  activeOfferWhere,
  applyOfferToPrice,
  pickActiveOffer,
  round2,
} from "./weekly-discount.utils.js";

const publicProductWhere: Prisma.ProductWhereInput = {
  isDeleted: false,
  isActive: true,
  isHiddenByAdmin: false,
  status: ProductStatus.APPROVED,
  category: { isDeleted: false, isActive: true },
  seller: { isDeleted: false, isActive: true },
};

const offerProductInclude = {
  variants: {
    where: { isActive: true },
    orderBy: { createdAt: "asc" as const },
  },
  images: { orderBy: { sortOrder: "asc" as const } },
  category: { select: { id: true, name: true, slug: true } },
  seller: { select: { id: true, name: true, slug: true, logo: true } },
  reviews: { where: { isVisible: true }, select: { rating: true } },
  weeklyDiscounts: {
    where: { status: OfferStatus.APPROVED, isActive: true },
    orderBy: { createdAt: "desc" as const },
  },
} as const;

const adminOfferInclude = {
  product: {
    include: {
      variants: {
        where: { isActive: true },
        select: { price: true, mrp: true },
      },
      images: {
        orderBy: { sortOrder: "asc" as const },
        take: 1,
      },
    },
  },
  seller: { select: { id: true, name: true, slug: true } },
  requestedBy: { select: { id: true, name: true, email: true } },
  reviewedBy: { select: { id: true, name: true, email: true } },
} as const;

type AdminOfferRow = Prisma.WeeklyDiscountGetPayload<{
  include: typeof adminOfferInclude;
}>;

const getRatingSummary = (reviews: { rating: number }[]) => {
  if (reviews.length === 0) {
    return { averageRating: null, reviewCount: 0 };
  }

  const total = reviews.reduce((sum, review) => sum + review.rating, 0);

  return {
    averageRating: Math.round((total / reviews.length) * 100) / 100,
    reviewCount: reviews.length,
  };
};

const mapAdminOffer = (offer: AdminOfferRow) => {
  const prices = offer.product.variants.map((variant) => variant.price);

  return {
    id: offer.id,
    productId: offer.productId,
    sellerId: offer.sellerId,
    discountType: offer.discountType,
    discountValue: offer.discountValue,
    startAt: offer.startAt,
    endAt: offer.endAt,
    status: offer.status,
    isActive: offer.isActive,
    rejectionReason: offer.rejectionReason,
    reviewedAt: offer.reviewedAt,
    createdAt: offer.createdAt,
    updatedAt: offer.updatedAt,
    product: {
      id: offer.product.id,
      name: offer.product.name,
      slug: offer.product.slug,
      status: offer.product.status,
      image: offer.product.images[0]?.url ?? null,
      minPrice: prices.length ? Math.min(...prices) : null,
      maxPrice: prices.length ? Math.max(...prices) : null,
    },
    seller: offer.seller,
    requestedBy: offer.requestedBy,
    reviewedBy: offer.reviewedBy,
  };
};

const getActiveSeller = async (userId: string) => {
  const seller = await prisma.seller.findUnique({ where: { userId } });

  if (!seller || seller.isDeleted || !seller.isActive) {
    throw new AppError(403, "Seller profile is not active");
  }

  return seller;
};

const validateWindow = (
  startAt: Date,
  endAt: Date,
  requireFuture = true,
) => {
  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
    throw new AppError(400, "Invalid offer dates");
  }

  if (endAt <= startAt) {
    throw new AppError(400, "Offer end date must be after start date");
  }

  if (requireFuture && endAt <= new Date()) {
    throw new AppError(400, "Offer end date must be in the future");
  }
};

const validateValue = (
  discountType: DiscountType,
  discountValue: number,
  prices: number[],
) => {
  if (discountValue <= 0) {
    throw new AppError(400, "Discount value must be positive");
  }

  if (discountType === DiscountType.PERCENTAGE && discountValue > 90) {
    throw new AppError(400, "Percentage discount cannot exceed 90%");
  }

  if (discountType === DiscountType.FIXED && prices.length > 0) {
    const lowestPrice = Math.min(...prices);

    if (discountValue >= lowestPrice) {
      throw new AppError(
        400,
        `Fixed discount must be less than the lowest product price (${lowestPrice})`,
      );
    }
  }
};

const ensureNoOverlap = async (
  productId: string,
  startAt: Date,
  endAt: Date,
  excludeId?: string,
) => {
  const overlap = await prisma.weeklyDiscount.findFirst({
    where: {
      productId,
      ...(excludeId ? { id: { not: excludeId } } : {}),
      status: { in: [OfferStatus.PENDING, OfferStatus.APPROVED] },
      isActive: true,
      startAt: { lte: endAt },
      endAt: { gte: startAt },
    },
  });

  if (overlap) {
    throw new AppError(
      409,
      "An active or pending weekly discount already exists for this product in the selected period",
    );
  }
};

const notifyAdmins = async (title: string, message: string, data: Prisma.InputJsonValue) => {
  try {
    const admins = await prisma.user.findMany({
      where: { role: "ADMIN", status: "ACTIVE", isDeleted: false },
      select: { id: true },
    });

    await createNotifications(
      admins.map((admin) => ({
        userId: admin.id,
        type: NotificationType.WEEKLY_DISCOUNT,
        title,
        message,
        data,
      })),
    );
  } catch (error) {
    console.error("Weekly discount admin notification failed", error);
  }
};

const notifySeller = async (
  offer: {
    productId: string;
    sellerId: string | null;
    discountType: DiscountType;
    discountValue: number;
    status: OfferStatus;
    rejectionReason: string | null;
    product: { name: string };
  },
) => {
  try {
    const seller = offer.sellerId
      ? await prisma.seller.findUnique({
          where: { id: offer.sellerId },
          select: { userId: true, email: true },
        })
      : null;

    if (!seller?.userId) {
      return;
    }

    const discountText =
      offer.discountType === DiscountType.PERCENTAGE
        ? `${offer.discountValue}%`
        : `৳${offer.discountValue}`;

    const approved = offer.status === OfferStatus.APPROVED;
    const title = approved
      ? "Weekly discount approved"
      : "Weekly discount rejected";
    const message = approved
      ? `Your weekly discount (${discountText}) for "${offer.product.name}" has been approved and is now live.`
      : `Your weekly discount request for "${offer.product.name}" was rejected: ${offer.rejectionReason ?? "No reason provided"}`;

    await createNotifications([
      {
        userId: seller.userId,
        type: NotificationType.WEEKLY_DISCOUNT,
        title,
        message,
        data: { productId: offer.productId },
      },
    ]);

    sendNotificationEmail(seller.email, title, message);
  } catch (error) {
    console.error("Weekly discount seller notification failed", error);
  }
};

const mapPublicOffer = (
  offer: {
    id: string;
    discountType: DiscountType;
    discountValue: number;
    startAt: Date;
    endAt: Date;
    createdAt: Date;
  },
  product: Prisma.ProductGetPayload<{
    include: typeof offerProductInclude;
  }>,
) => {
  const now = new Date();
  const activeOffer = pickActiveOffer(product.weeklyDiscounts, now) ?? {
    id: offer.id,
    discountType: offer.discountType,
    discountValue: offer.discountValue,
    startAt: offer.startAt,
    endAt: offer.endAt,
    status: OfferStatus.APPROVED,
    isActive: true,
  };

  const variants = product.variants.map((variant) => {
    const pricing = applyOfferToPrice(variant.price, activeOffer);

    return {
      ...variant,
      originalPrice: variant.price,
      effectivePrice: pricing.effectivePrice,
      discountAmount: pricing.discountAmount,
      discountPercent: pricing.discountPercent,
    };
  });

  const effectivePrices = variants.map((variant) => variant.effectivePrice);
  const originalPrices = variants.map((variant) => variant.originalPrice);
  const maxDiscountPercent = variants.reduce(
    (best, variant) => Math.max(best, variant.discountPercent),
    0,
  );
  const { reviews, weeklyDiscounts: _weeklyDiscounts, ...rest } = product;

  return {
    id: offer.id,
    discountType: activeOffer.discountType,
    discountValue: activeOffer.discountValue,
    startAt: activeOffer.startAt,
    endAt: activeOffer.endAt,
    createdAt: offer.createdAt,
    discountPercent: maxDiscountPercent,
    product: {
      ...rest,
      variants,
      minPrice: effectivePrices.length ? Math.min(...effectivePrices) : null,
      maxPrice: effectivePrices.length ? Math.max(...effectivePrices) : null,
      originalMinPrice: originalPrices.length
        ? Math.min(...originalPrices)
        : null,
      originalMaxPrice: originalPrices.length
        ? Math.max(...originalPrices)
        : null,
      primaryImage:
        product.images.find((image) => image.isPrimary)?.url ??
        product.images[0]?.url ??
        null,
      weeklyDiscount: {
        id: activeOffer.id,
        discountType: activeOffer.discountType,
        discountValue: activeOffer.discountValue,
        startAt: activeOffer.startAt,
        endAt: activeOffer.endAt,
        discountPercent: maxDiscountPercent,
      },
      ...getRatingSummary(reviews),
    },
  };
};

const listPublicOffers = async (query: IListPublicWeeklyDiscountsQuery) => {
  const { page, limit, categoryId, search, sort } = query;
  const now = new Date();

  const productWhere: Prisma.ProductWhereInput = {
    ...publicProductWhere,
    ...(categoryId ? { categoryId } : {}),
    ...(search
      ? { name: { contains: search, mode: "insensitive" } }
      : {}),
  };

  const offers = await prisma.weeklyDiscount.findMany({
    where: {
      ...activeOfferWhere(now),
      product: productWhere,
    },
    include: {
      product: { include: offerProductInclude },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  const mapped = offers
    .filter(
      (offer) =>
        offer.product.isActive &&
        !offer.product.isDeleted &&
        offer.product.status === ProductStatus.APPROVED,
    )
    .map((offer) => mapPublicOffer(offer, offer.product));

  mapped.sort((first, second) => {
    if (sort === "ending") {
      return first.endAt.getTime() - second.endAt.getTime();
    }

    if (sort === "price") {
      return (
        (first.product.minPrice ?? Number.MAX_SAFE_INTEGER) -
        (second.product.minPrice ?? Number.MAX_SAFE_INTEGER)
      );
    }

    if (sort === "newest") {
      return second.createdAt.getTime() - first.createdAt.getTime();
    }

    return second.discountPercent - first.discountPercent;
  });

  const total = mapped.length;

  return {
    items: mapped.slice((page - 1) * limit, page * limit),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const getCurrentOfferInfo = async () => {
  const now = new Date();

  const offers = await prisma.weeklyDiscount.findMany({
    where: {
      ...activeOfferWhere(now),
      product: publicProductWhere,
    },
    include: {
      product: {
        select: {
          variants: {
            where: { isActive: true },
            select: { price: true },
          },
        },
      },
    },
    orderBy: { endAt: "asc" },
  });

  let maxDiscountPercent = 0;

  for (const offer of offers) {
    for (const variant of offer.product.variants) {
      const pricing = applyOfferToPrice(variant.price, offer);
      maxDiscountPercent = Math.max(
        maxDiscountPercent,
        pricing.discountPercent,
      );
    }
  }

  return {
    activeCount: offers.length,
    maxDiscountPercent,
    endsAt: offers[0]?.endAt ?? null,
  };
};

const createSellerOffer = async (
  userId: string,
  payload: ICreateWeeklyDiscountPayload,
) => {
  const seller = await getActiveSeller(userId);

  const product = await prisma.product.findFirst({
    where: {
      id: payload.productId,
      sellerId: seller.id,
      isDeleted: false,
      isActive: true,
      status: ProductStatus.APPROVED,
    },
    include: {
      variants: { where: { isActive: true }, select: { price: true } },
    },
  });

  if (!product) {
    throw new AppError(
      404,
      "Only your approved and active products can receive a weekly discount",
    );
  }

  validateWindow(payload.startAt, payload.endAt);
  validateValue(
    payload.discountType,
    payload.discountValue,
    product.variants.map((variant) => variant.price),
  );
  await ensureNoOverlap(payload.productId, payload.startAt, payload.endAt);

  const created = await prisma.weeklyDiscount.create({
    data: {
      productId: payload.productId,
      sellerId: seller.id,
      discountType: payload.discountType,
      discountValue: payload.discountValue,
      startAt: payload.startAt,
      endAt: payload.endAt,
      status: OfferStatus.PENDING,
      requestedById: userId,
    },
    include: adminOfferInclude,
  });

  await notifyAdmins(
    "New weekly discount request",
    `${seller.name} requested a weekly discount for "${product.name}".`,
    { offerId: created.id, productId: product.id },
  );

  return mapAdminOffer(created);
};

const listSellerOffers = async (
  userId: string,
  query: IListMyWeeklyDiscountsQuery,
) => {
  const seller = await getActiveSeller(userId);
  const { page, limit, status: offerStatus } = query;

  const where: Prisma.WeeklyDiscountWhereInput = {
    sellerId: seller.id,
    ...(offerStatus ? { status: offerStatus } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.weeklyDiscount.findMany({
      where,
      include: adminOfferInclude,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.weeklyDiscount.count({ where }),
  ]);

  return {
    items: items.map(mapAdminOffer),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const cancelSellerOffer = async (userId: string, offerId: string) => {
  const seller = await getActiveSeller(userId);

  const offer = await prisma.weeklyDiscount.findFirst({
    where: { id: offerId, sellerId: seller.id },
  });

  if (!offer) {
    throw new AppError(404, "Weekly discount request not found");
  }

  if (offer.status !== OfferStatus.PENDING) {
    throw new AppError(409, "Only pending requests can be cancelled");
  }

  await prisma.weeklyDiscount.delete({ where: { id: offer.id } });

  return { message: "Weekly discount request cancelled" };
};

const createAdminOffer = async (
  adminId: string,
  payload: ICreateWeeklyDiscountPayload,
) => {
  const product = await prisma.product.findFirst({
    where: {
      id: payload.productId,
      isDeleted: false,
      isActive: true,
      status: ProductStatus.APPROVED,
    },
    include: {
      variants: { where: { isActive: true }, select: { price: true } },
    },
  });

  if (!product) {
    throw new AppError(404, "Approved and active product not found");
  }

  validateWindow(payload.startAt, payload.endAt);
  validateValue(
    payload.discountType,
    payload.discountValue,
    product.variants.map((variant) => variant.price),
  );
  await ensureNoOverlap(payload.productId, payload.startAt, payload.endAt);

  const created = await prisma.weeklyDiscount.create({
    data: {
      productId: payload.productId,
      sellerId: product.sellerId,
      discountType: payload.discountType,
      discountValue: payload.discountValue,
      startAt: payload.startAt,
      endAt: payload.endAt,
      status: OfferStatus.APPROVED,
      isActive: true,
      requestedById: adminId,
      reviewedById: adminId,
      reviewedAt: new Date(),
    },
    include: adminOfferInclude,
  });

  return mapAdminOffer(created);
};

const listAdminOffers = async (query: IListAdminWeeklyDiscountsQuery) => {
  const { page, limit, status: offerStatus, search } = query;

  const where: Prisma.WeeklyDiscountWhereInput = {
    ...(offerStatus ? { status: offerStatus } : {}),
    ...(search
      ? {
          product: {
            name: { contains: search, mode: "insensitive" },
          },
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.weeklyDiscount.findMany({
      where,
      include: adminOfferInclude,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.weeklyDiscount.count({ where }),
  ]);

  return {
    items: items.map(mapAdminOffer),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const updateAdminOffer = async (
  offerId: string,
  adminId: string,
  payload: IUpdateWeeklyDiscountPayload,
) => {
  const existing = await prisma.weeklyDiscount.findUnique({
    where: { id: offerId },
    include: {
      product: {
        include: {
          variants: { where: { isActive: true }, select: { price: true } },
        },
      },
    },
  });

  if (!existing) {
    throw new AppError(404, "Weekly discount not found");
  }

  const nextType = payload.discountType ?? existing.discountType;
  const nextValue = payload.discountValue ?? existing.discountValue;
  const nextStart = payload.startAt ?? existing.startAt;
  const nextEnd = payload.endAt ?? existing.endAt;
  const nextStatus = payload.status ?? existing.status;
  const nextIsActive = payload.isActive ?? existing.isActive;

  const datesOrDiscountChanged =
    nextType !== existing.discountType ||
    nextValue !== existing.discountValue ||
    nextStart.getTime() !== existing.startAt.getTime() ||
    nextEnd.getTime() !== existing.endAt.getTime();
  const requireFuture =
    datesOrDiscountChanged ||
    payload.status === OfferStatus.APPROVED ||
    payload.status === OfferStatus.PENDING;

  validateWindow(nextStart, nextEnd, requireFuture);
  validateValue(
    nextType,
    nextValue,
    existing.product.variants.map((variant) => variant.price),
  );

  const willBlockSlot =
    nextIsActive &&
    (nextStatus === OfferStatus.PENDING ||
      nextStatus === OfferStatus.APPROVED);

  if (datesOrDiscountChanged || (willBlockSlot && !existing.isActive)) {
    if (willBlockSlot) {
      await ensureNoOverlap(
        existing.productId,
        nextStart,
        nextEnd,
        existing.id,
      );
    }
  }

  if (
    nextStatus === OfferStatus.REJECTED &&
    payload.status === OfferStatus.REJECTED &&
    !payload.rejectionReason?.trim()
  ) {
    throw new AppError(400, "Rejection reason is required");
  }

  const updated = await prisma.weeklyDiscount.update({
    where: { id: existing.id },
    data: {
      ...(payload.discountType !== undefined
        ? { discountType: payload.discountType }
        : {}),
      ...(payload.discountValue !== undefined
        ? { discountValue: payload.discountValue }
        : {}),
      ...(payload.startAt !== undefined ? { startAt: payload.startAt } : {}),
      ...(payload.endAt !== undefined ? { endAt: payload.endAt } : {}),
      ...(payload.status !== undefined
        ? {
            status: payload.status,
            ...(payload.status === OfferStatus.APPROVED
              ? {
                  reviewedById: adminId,
                  reviewedAt: new Date(),
                  rejectionReason: null,
                }
              : {}),
            ...(payload.status === OfferStatus.REJECTED
              ? {
                  reviewedById: adminId,
                  reviewedAt: new Date(),
                  rejectionReason: payload.rejectionReason?.trim(),
                }
              : {}),
            ...(payload.status === OfferStatus.PENDING
              ? {
                  reviewedById: null,
                  reviewedAt: null,
                  rejectionReason: null,
                }
              : {}),
          }
        : {}),
      ...(payload.isActive !== undefined
        ? { isActive: payload.isActive }
        : {}),
    },
    include: adminOfferInclude,
  });

  if (
    payload.status === OfferStatus.APPROVED ||
    payload.status === OfferStatus.REJECTED
  ) {
    await notifySeller(updated);
  }

  return mapAdminOffer(updated);
};

const deleteAdminOffer = async (offerId: string) => {
  const existing = await prisma.weeklyDiscount.findUnique({
    where: { id: offerId },
  });

  if (!existing) {
    throw new AppError(404, "Weekly discount not found");
  }

  await prisma.weeklyDiscount.delete({ where: { id: existing.id } });

  return { message: "Weekly discount deleted successfully" };
};

export const WeeklyDiscountService = {
  listPublicOffers,
  getCurrentOfferInfo,
  createSellerOffer,
  listSellerOffers,
  cancelSellerOffer,
  createAdminOffer,
  listAdminOffers,
  updateAdminOffer,
  deleteAdminOffer,
};

export { round2 };
