import { Prisma } from "../../../generated/prisma/client.js";
import {
  NotificationType,
  SellerOrderStatus,
} from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../shared/AppError.js";
import { getOrCreateCustomer } from "../../shared/customer.js";
import { createNotifications } from "../notification/notification.service.js";
import {
  ICreateReviewPayload,
  IListAdminReviewsQuery,
  IListReviewsQuery,
  IUpdateReviewPayload,
} from "./review.interface.js";

const reviewInclude = {
  customer: { select: { id: true, name: true, profilePhoto: true } },
  product: { select: { id: true, name: true, slug: true } },
} as const;

const recomputeSellerRating = async (sellerId: string) => {
  const aggregate = await prisma.review.aggregate({
    where: {
      isVisible: true,
      product: { sellerId },
    },
    _avg: { rating: true },
  });

  await prisma.seller.update({
    where: { id: sellerId },
    data: { averageRating: aggregate._avg.rating ?? 0 },
  });
};

const getSellerForUser = async (userId: string) => {
  const seller = await prisma.seller.findUnique({ where: { userId } });

  if (!seller || seller.isDeleted || !seller.isActive) {
    throw new AppError(403, "Seller profile is not active");
  }

  return seller;
};

const createReview = async (userId: string, payload: ICreateReviewPayload) => {
  const customer = await getOrCreateCustomer(userId);

  const orderItem = await prisma.orderItem.findUnique({
    where: { id: payload.orderItemId },
    include: {
      sellerOrder: {
        include: {
          order: { select: { customerId: true, orderNumber: true } },
        },
      },
    },
  });

  if (!orderItem) {
    throw new AppError(404, "Order item not found");
  }

  if (orderItem.sellerOrder.order.customerId !== customer.id) {
    throw new AppError(403, "You can only review your own order items");
  }

  if (orderItem.sellerOrder.status !== SellerOrderStatus.DELIVERED) {
    throw new AppError(409, "You can review only delivered items");
  }

  if (!orderItem.productId) {
    throw new AppError(400, "Product is no longer available for review");
  }

  const existingReview = await prisma.review.findUnique({
    where: { orderItemId: orderItem.id },
  });

  if (existingReview) {
    throw new AppError(409, "You have already reviewed this item");
  }

  const product = await prisma.product.findUnique({
    where: { id: orderItem.productId },
    select: {
      id: true,
      name: true,
      sellerId: true,
      seller: { select: { userId: true } },
    },
  });

  if (!product) {
    throw new AppError(404, "Product not found");
  }

  const review = await prisma.review.create({
    data: {
      customerId: customer.id,
      productId: product.id,
      orderItemId: orderItem.id,
      rating: payload.rating,
      comment: payload.comment,
    },
    include: reviewInclude,
  });

  await recomputeSellerRating(product.sellerId);

  if (product.seller.userId) {
    try {
      await createNotifications([
        {
          userId: product.seller.userId,
          type: NotificationType.PRODUCT_REVIEW,
          title: "New review received",
          message: `A customer rated "${product.name}" ${payload.rating} out of 5.`,
          data: { productId: product.id, reviewId: review.id },
        },
      ]);
    } catch (error) {
      console.error("Review notification failed", error);
    }
  }

  return review;
};

const getProductReviews = async (
  productId: string,
  query: IListReviewsQuery,
) => {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true },
  });

  if (!product) {
    throw new AppError(404, "Product not found");
  }

  const { page, limit } = query;
  const where: Prisma.ReviewWhereInput = {
    productId,
    isVisible: true,
  };

  const [items, total, aggregate, grouped] = await Promise.all([
    prisma.review.findMany({
      where,
      include: reviewInclude,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.review.count({ where }),
    prisma.review.aggregate({
      where,
      _avg: { rating: true },
    }),
    prisma.review.groupBy({
      by: ["rating"],
      where,
      _count: { _all: true },
    }),
  ]);

  const counts = new Map(
    grouped.map((entry: any) => [entry.rating, entry._count._all]),
  );

  return {
    items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    stats: {
      averageRating: aggregate._avg.rating ?? 0,
      totalReviews: total,
      distribution: [1, 2, 3, 4, 5].map((rating) => ({
        rating,
        count: counts.get(rating) ?? 0,
      })),
    },
  };
};

const getMyReviews = async (userId: string, query: IListReviewsQuery) => {
  const customer = await getOrCreateCustomer(userId);
  const { page, limit } = query;
  const where: Prisma.ReviewWhereInput = { customerId: customer.id };

  const [items, total] = await Promise.all([
    prisma.review.findMany({
      where,
      include: reviewInclude,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.review.count({ where }),
  ]);

  return {
    items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const updateMyReview = async (
  userId: string,
  reviewId: string,
  payload: IUpdateReviewPayload,
) => {
  const customer = await getOrCreateCustomer(userId);

  const review = await prisma.review.findFirst({
    where: { id: reviewId, customerId: customer.id },
    include: { product: { select: { sellerId: true } } },
  });

  if (!review) {
    throw new AppError(404, "Review not found");
  }

  const updated = await prisma.review.update({
    where: { id: reviewId },
    data: payload,
    include: reviewInclude,
  });

  await recomputeSellerRating(review.product.sellerId);

  return updated;
};

const deleteMyReview = async (userId: string, reviewId: string) => {
  const customer = await getOrCreateCustomer(userId);

  const review = await prisma.review.findFirst({
    where: { id: reviewId, customerId: customer.id },
    include: { product: { select: { sellerId: true } } },
  });

  if (!review) {
    throw new AppError(404, "Review not found");
  }

  await prisma.review.delete({ where: { id: reviewId } });
  await recomputeSellerRating(review.product.sellerId);

  return { message: "Review deleted successfully" };
};

const getSellerReviews = async (userId: string, query: IListReviewsQuery) => {
  const seller = await getSellerForUser(userId);
  const { page, limit } = query;

  const where: Prisma.ReviewWhereInput = {
    product: { sellerId: seller.id },
  };

  const [items, total] = await Promise.all([
    prisma.review.findMany({
      where,
      include: reviewInclude,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.review.count({ where }),
  ]);

  return {
    items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const replyToReview = async (
  userId: string,
  reviewId: string,
  reply: string,
) => {
  const seller = await getSellerForUser(userId);

  const review = await prisma.review.findUnique({
    where: { id: reviewId },
    include: {
      product: { select: { id: true, name: true, sellerId: true } },
      customer: { select: { userId: true } },
    },
  });

  if (!review) {
    throw new AppError(404, "Review not found");
  }

  if (review.product.sellerId !== seller.id) {
    throw new AppError(403, "You can only reply to reviews on your products");
  }

  const updated = await prisma.review.update({
    where: { id: reviewId },
    data: { sellerReply: reply, repliedAt: new Date() },
    include: reviewInclude,
  });

  if (review.customer.userId) {
    try {
      await createNotifications([
        {
          userId: review.customer.userId,
          type: NotificationType.REVIEW_REPLY,
          title: "Seller replied to your review",
          message: `${seller.name} replied to your review on "${review.product.name}".`,
          data: { reviewId, productId: review.product.id },
        },
      ]);
    } catch (error) {
      console.error("Review reply notification failed", error);
    }
  }

  return updated;
};

const getAllReviews = async (query: IListAdminReviewsQuery) => {
  const { page, limit, isVisible, productId } = query;

  const where: Prisma.ReviewWhereInput = {
    ...(isVisible !== undefined ? { isVisible } : {}),
    ...(productId ? { productId } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.review.findMany({
      where,
      include: reviewInclude,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.review.count({ where }),
  ]);

  return {
    items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const setReviewVisibility = async (reviewId: string, isVisible: boolean) => {
  const review = await prisma.review.findUnique({
    where: { id: reviewId },
    include: { product: { select: { sellerId: true } } },
  });

  if (!review) {
    throw new AppError(404, "Review not found");
  }

  const updated = await prisma.review.update({
    where: { id: reviewId },
    data: { isVisible },
    include: reviewInclude,
  });

  await recomputeSellerRating(review.product.sellerId);

  return updated;
};

export const ReviewService = {
  createReview,
  getProductReviews,
  getMyReviews,
  updateMyReview,
  deleteMyReview,
  getSellerReviews,
  replyToReview,
  getAllReviews,
  setReviewVisibility,
};
