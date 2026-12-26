import { Prisma } from "../../../generated/prisma/client";
import {
  NotificationType,
  OfferStatus,
  ProductStatus,
} from "../../../generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../shared/AppError";
import { createUniqueSlug } from "../../utils/slug";
import {
  applyOfferToPrice,
  pickActiveOffer,
  serializeOffer,
} from "../weekly-discount/weekly-discount.utils";
import { createNotifications } from "../notification/notification.service";
import {
  ICreateProductPayload,
  IListAdminProductsQuery,
  IListMyProductsQuery,
  IListProductsQuery,
  IUpdateProductPayload,
  IUpdateProductStockPayload,
} from "./product.interface";

const productInclude = {
  variants: { orderBy: { createdAt: "asc" } },
  images: { orderBy: { sortOrder: "asc" } },
  category: { select: { id: true, name: true, slug: true } },
  seller: { select: { id: true, name: true, slug: true, logo: true } },
  reviews: { where: { isVisible: true }, select: { rating: true } },
  weeklyDiscounts: {
    where: { status: OfferStatus.APPROVED, isActive: true },
    orderBy: { createdAt: "desc" },
  },
} as const;

type ProductWithRelations = Prisma.ProductGetPayload<{
  include: typeof productInclude;
}>;

const getActiveSeller = async (userId: string) => {
  const seller = await prisma.seller.findUnique({ where: { userId } });

  if (!seller || seller.isDeleted || !seller.isActive) {
    throw new AppError(403, "Seller profile is not active");
  }

  return seller;
};

const ensureActiveCategory = async (categoryId: string) => {
  const category = await prisma.category.findUnique({
    where: { id: categoryId },
  });

  if (!category || category.isDeleted || !category.isActive) {
    throw new AppError(404, "Category not found");
  }

  return category;
};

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

const withPriceRange = (product: ProductWithRelations) => {
  const activeVariants = product.variants.filter((variant) => variant.isActive);
  const activeOffer = pickActiveOffer(product.weeklyDiscounts);
  const variants = activeVariants.map((variant) => {
    const pricing = applyOfferToPrice(variant.price, activeOffer);

    return {
      ...variant,
      originalPrice: variant.price,
      effectivePrice: pricing.effectivePrice,
      discountAmount: pricing.discountAmount,
      discountPercent: pricing.discountPercent,
    };
  });
  const prices = variants.map((variant) => variant.effectivePrice);
  const originalPrices = variants.map((variant) => variant.originalPrice);
  const maxDiscountPercent = variants.reduce(
    (best, variant) => Math.max(best, variant.discountPercent),
    0,
  );
  const { reviews, weeklyDiscounts: _weeklyDiscounts, ...rest } = product;

  return {
    ...rest,
    variants,
    minPrice: prices.length ? Math.min(...prices) : null,
    maxPrice: prices.length ? Math.max(...prices) : null,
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
    weeklyDiscount: activeOffer
      ? {
          ...serializeOffer(activeOffer),
          discountPercent: maxDiscountPercent,
        }
      : null,
    ...getRatingSummary(reviews),
  };
};

const withPriceSummary = (product: ProductWithRelations) => {
  const prices = product.variants.map((variant) => variant.price);
  const {
    reviews,
    weeklyDiscounts: _weeklyDiscounts,
    ...rest
  } = product;

  return {
    ...rest,
    minPrice: prices.length ? Math.min(...prices) : null,
    maxPrice: prices.length ? Math.max(...prices) : null,
    primaryImage:
      product.images.find((image) => image.isPrimary)?.url ??
      product.images[0]?.url ??
      null,
    ...getRatingSummary(reviews),
  };
};

const createProduct = async (
  userId: string,
  payload: ICreateProductPayload,
) => {
  const seller = await getActiveSeller(userId);
  await ensureActiveCategory(payload.categoryId);

  const slug = await createUniqueSlug(payload.name, async (candidate) => {
    const existing = await prisma.product.findUnique({
      where: { slug: candidate },
    });
    return Boolean(existing);
  });

  return prisma.product.create({
    data: {
      name: payload.name,
      description: payload.description,
      specifications: payload.specifications,
      benefits: payload.benefits,
      instructions: payload.instructions,
      details: payload.details,
      brand: payload.brand ?? null,
      lowStockThreshold: payload.lowStockThreshold ?? 5,
      storageType: payload.storageType ?? null,
      storageTemperature: payload.storageTemperature ?? null,
      expiryDate: payload.expiryDate ?? null,
      cutType: payload.cutType ?? null,
      sourceFarm: payload.sourceFarm ?? null,
      packingDate: payload.packingDate ?? null,
      shelfLife: payload.shelfLife ?? null,
      dietaryType: payload.dietaryType ?? null,
      isHalal: payload.isHalal ?? false,
      ingredients: payload.ingredients ?? null,
      allergenInfo: payload.allergenInfo ?? null,
      nutritionInfo: payload.nutritionInfo ?? null,
      volume: payload.volume ?? null,
      sugarContent: payload.sugarContent ?? null,
      fragrance: payload.fragrance ?? null,
      safetyWarning: payload.safetyWarning ?? null,
      returnPolicy: payload.returnPolicy ?? null,
      slug,
      categoryId: payload.categoryId,
      sellerId: seller.id,
      status: ProductStatus.APPROVED,
      variants: {
        create: payload.variants.map((variant, index) => ({
          label: variant.label,
          unit: variant.unit,
          price: variant.price,
          mrp: variant.mrp,
          stock: variant.stock,
          sku: variant.sku,
          isDefault: variant.isDefault ?? index === 0,
        })),
      },
      images: payload.images?.length
        ? {
            create: payload.images.map((url, index) => ({
              url,
              isPrimary: index === 0,
              sortOrder: index,
            })),
          }
        : undefined,
    },
    include: productInclude,
  });
};

const updateProduct = async (
  userId: string,
  productId: string,
  payload: IUpdateProductPayload,
) => {
  const seller = await getActiveSeller(userId);
  const product = await prisma.product.findUnique({
    where: { id: productId },
  });

  if (!product || product.isDeleted) {
    throw new AppError(404, "Product not found");
  }

  if (product.sellerId !== seller.id) {
    throw new AppError(403, "You can only update your own products");
  }

  if (payload.categoryId) {
    await ensureActiveCategory(payload.categoryId);
  }

  if (payload.variants) {
    const existingVariants = await prisma.productVariant.findMany({
      where: { productId },
      select: { id: true },
    });
    const existingIds = new Set(existingVariants.map((variant) => variant.id));

    for (const variant of payload.variants) {
      if (variant.id && !existingIds.has(variant.id)) {
        throw new AppError(
          400,
          `Variant ${variant.id} does not belong to this product`,
        );
      }
    }
  }

  const variantWrites:
    | Prisma.ProductVariantUpdateManyWithoutProductNestedInput
    | undefined = payload.variants
    ? {
        deleteMany: {
          id: {
            notIn: payload.variants.flatMap((variant) =>
              variant.id ? [variant.id] : [],
            ),
          },
        },
        update: payload.variants
          .filter((variant) => variant.id)
          .map((variant) => ({
            where: { id: variant.id as string },
            data: {
              label: variant.label,
              unit: variant.unit,
              price: variant.price,
              mrp: variant.mrp,
              stock: variant.stock,
              sku: variant.sku,
              isDefault: variant.isDefault,
            },
          })),
        create: payload.variants
          .filter((variant) => !variant.id)
          .map((variant) => ({
            label: variant.label,
            unit: variant.unit,
            price: variant.price,
            mrp: variant.mrp,
            stock: variant.stock,
            sku: variant.sku,
            isDefault: variant.isDefault,
          })),
      }
    : undefined;

  return prisma.product.update({
    where: { id: productId },
    data: {
      ...(payload.name !== undefined ? { name: payload.name } : {}),
      ...(payload.description !== undefined
        ? { description: payload.description }
        : {}),
      ...(payload.specifications !== undefined
        ? { specifications: payload.specifications }
        : {}),
      ...(payload.benefits !== undefined
        ? { benefits: payload.benefits }
        : {}),
      ...(payload.instructions !== undefined
        ? { instructions: payload.instructions }
        : {}),
      ...(payload.details !== undefined
        ? { details: payload.details }
        : {}),
      ...(payload.brand !== undefined ? { brand: payload.brand } : {}),
      ...(payload.lowStockThreshold !== undefined
        ? { lowStockThreshold: payload.lowStockThreshold }
        : {}),
      ...(payload.storageType !== undefined
        ? { storageType: payload.storageType }
        : {}),
      ...(payload.storageTemperature !== undefined
        ? { storageTemperature: payload.storageTemperature }
        : {}),
      ...(payload.expiryDate !== undefined
        ? { expiryDate: payload.expiryDate }
        : {}),
      ...(payload.cutType !== undefined
        ? { cutType: payload.cutType }
        : {}),
      ...(payload.sourceFarm !== undefined
        ? { sourceFarm: payload.sourceFarm }
        : {}),
      ...(payload.packingDate !== undefined
        ? { packingDate: payload.packingDate }
        : {}),
      ...(payload.shelfLife !== undefined
        ? { shelfLife: payload.shelfLife }
        : {}),
      ...(payload.dietaryType !== undefined
        ? { dietaryType: payload.dietaryType }
        : {}),
      ...(payload.isHalal !== undefined
        ? { isHalal: payload.isHalal }
        : {}),
      ...(payload.ingredients !== undefined
        ? { ingredients: payload.ingredients }
        : {}),
      ...(payload.allergenInfo !== undefined
        ? { allergenInfo: payload.allergenInfo }
        : {}),
      ...(payload.nutritionInfo !== undefined
        ? { nutritionInfo: payload.nutritionInfo }
        : {}),
      ...(payload.volume !== undefined
        ? { volume: payload.volume }
        : {}),
      ...(payload.sugarContent !== undefined
        ? { sugarContent: payload.sugarContent }
        : {}),
      ...(payload.fragrance !== undefined
        ? { fragrance: payload.fragrance }
        : {}),
      ...(payload.safetyWarning !== undefined
        ? { safetyWarning: payload.safetyWarning }
        : {}),
      ...(payload.returnPolicy !== undefined
        ? { returnPolicy: payload.returnPolicy }
        : {}),
      ...(payload.categoryId !== undefined
        ? { categoryId: payload.categoryId }
        : {}),
      ...(payload.isActive !== undefined
        ? { isActive: payload.isActive }
        : {}),
      status: ProductStatus.APPROVED,
      rejectionReason: null,
      ...(variantWrites ? { variants: variantWrites } : {}),
      ...(payload.images !== undefined
        ? {
            images: {
              deleteMany: {},
              create: payload.images.map((url, index) => ({
                url,
                isPrimary: index === 0,
                sortOrder: index,
              })),
            },
          }
        : {}),
    },
    include: productInclude,
  });
};

const updateProductStock = async (
  userId: string,
  productId: string,
  payload: IUpdateProductStockPayload,
) => {
  const seller = await getActiveSeller(userId);
  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: { variants: { select: { id: true } } },
  });

  if (!product || product.isDeleted) {
    throw new AppError(404, "Product not found");
  }

  if (product.sellerId !== seller.id) {
    throw new AppError(403, "You can only update your own products");
  }

  const variantIds = new Set(product.variants.map((variant) => variant.id));

  for (const variant of payload.variants) {
    if (!variantIds.has(variant.id)) {
      throw new AppError(
        400,
        `Variant ${variant.id} does not belong to this product`,
      );
    }
  }

  await prisma.$transaction(
    payload.variants.map((variant) =>
      prisma.productVariant.update({
        where: { id: variant.id },
        data: { stock: variant.stock },
      }),
    ),
  );

  return getMyProductById(userId, productId);
};

const getMyProducts = async (
  userId: string,
  query: IListMyProductsQuery,
) => {
  const seller = await getActiveSeller(userId);
  const { page, limit, status: productStatus, search } = query;

  const where: Prisma.ProductWhereInput = {
    sellerId: seller.id,
    isDeleted: false,
    ...(productStatus ? { status: productStatus } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.product.findMany({
      where,
      include: productInclude,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.product.count({ where }),
  ]);

  return {
    items: items.map(withPriceSummary),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const getMyProductById = async (userId: string, productId: string) => {
  const seller = await getActiveSeller(userId);

  const product = await prisma.product.findFirst({
    where: {
      id: productId,
      sellerId: seller.id,
      isDeleted: false,
    },
    include: productInclude,
  });

  if (!product) {
    throw new AppError(404, "Product not found");
  }

  return withPriceSummary(product);
};

const deleteMyProduct = async (userId: string, productId: string) => {
  const seller = await getActiveSeller(userId);

  const product = await prisma.product.findFirst({
    where: {
      id: productId,
      sellerId: seller.id,
      isDeleted: false,
    },
  });

  if (!product) {
    throw new AppError(404, "Product not found");
  }

  await prisma.product.update({
    where: { id: productId },
    data: {
      isDeleted: true,
      isActive: false,
      deletedAt: new Date(),
    },
  });

  return { message: "Product deleted successfully" };
};

const getAdminProducts = async (query: IListAdminProductsQuery) => {
  const {
    page,
    limit,
    status: productStatus,
    search,
    sellerId,
    categoryId,
    hidden,
  } = query;

  const where: Prisma.ProductWhereInput = {
    isDeleted: false,
    ...(hidden !== undefined ? { isHiddenByAdmin: hidden } : {}),
    ...(productStatus ? { status: productStatus } : {}),
    ...(sellerId ? { sellerId } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.product.findMany({
      where,
      include: productInclude,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.product.count({ where }),
  ]);

  return {
    items: items.map(withPriceSummary),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const approveProduct = async (productId: string, adminId: string) => {
  const result = await prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({
      where: { id: productId },
      include: { seller: true },
    });

    if (!product || product.isDeleted) {
      throw new AppError(404, "Product not found");
    }

    if (product.status === ProductStatus.APPROVED) {
      throw new AppError(409, "Product is already approved");
    }

    if (product.seller.isDeleted || !product.seller.isActive) {
      throw new AppError(409, "Seller profile is not active");
    }

    return tx.product.update({
      where: { id: productId },
      data: {
        status: ProductStatus.APPROVED,
        rejectionReason: null,
        reviewedById: adminId,
        reviewedAt: new Date(),
      },
      include: productInclude,
    });
  }, { timeout: 20000 });

  try {
    const seller = await prisma.seller.findUnique({
      where: { id: result.sellerId },
      select: { userId: true },
    });

    if (seller?.userId) {
      await createNotifications([
        {
          userId: seller.userId,
          type: NotificationType.PRODUCT_STATUS,
          title: "Product approved",
          message: `Your product "${result.name}" has been approved and is now live.`,
          data: { productId: result.id },
        },
      ]);
    }
  } catch (error) {
    console.error("Product approval notification failed", error);
  }

  return result;
};

const rejectProduct = async (
  productId: string,
  adminId: string,
  reason: string,
) => {
  const result = await prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({
      where: { id: productId },
    });

    if (!product || product.isDeleted) {
      throw new AppError(404, "Product not found");
    }

    return tx.product.update({
      where: { id: productId },
      data: {
        status: ProductStatus.REJECTED,
        rejectionReason: reason,
        reviewedById: adminId,
        reviewedAt: new Date(),
      },
      include: productInclude,
    });
  }, { timeout: 20000 });

  try {
    const seller = await prisma.seller.findUnique({
      where: { id: result.sellerId },
      select: { userId: true },
    });

    if (seller?.userId) {
      await createNotifications([
        {
          userId: seller.userId,
          type: NotificationType.PRODUCT_STATUS,
          title: "Product rejected",
          message: `Your product "${result.name}" was rejected: ${reason}`,
          data: { productId: result.id },
        },
      ]);
    }
  } catch (error) {
    console.error("Product rejection notification failed", error);
  }

  return result;
};

const setProductFeatured = async (
  productId: string,
  isFeatured: boolean,
) => {
  const product = await prisma.product.findFirst({
    where: { id: productId, isDeleted: false },
    include: productInclude,
  });

  if (!product) {
    throw new AppError(404, "Product not found");
  }

  if (
    isFeatured &&
    (product.status !== ProductStatus.APPROVED ||
      !product.isActive ||
      product.isHiddenByAdmin)
  ) {
    throw new AppError(
      400,
      "Hidden or inactive products cannot be marked as featured",
    );
  }

  const updated = await prisma.product.update({
    where: { id: productId },
    data: { isFeatured },
    include: productInclude,
  });

  return withPriceSummary(updated);
};

const setProductVisibility = async (
  productId: string,
  hidden: boolean,
) => {
  const product = await prisma.product.findFirst({
    where: { id: productId, isDeleted: false },
    include: productInclude,
  });

  if (!product) {
    throw new AppError(404, "Product not found");
  }

  const updated = await prisma.product.update({
    where: { id: productId },
    data: {
      isHiddenByAdmin: hidden,
      ...(hidden ? { isFeatured: false } : {}),
    },
    include: productInclude,
  });

  return withPriceSummary(updated);
};

const getPublicProducts = async (query: IListProductsQuery) => {
  const {
    page,
    limit,
    categoryId,
    categoryIds,
    sellerId,
    search,
    minPrice,
    maxPrice,
    inStock,
    onSale,
    featured,
    sort,
  } = query;

  const uniqueCategoryIds = [
    ...new Set(
      [
        ...(categoryId ? [categoryId] : []),
        ...(categoryIds
          ? categoryIds
              .split(",")
              .map((value) => value.trim())
              .filter(Boolean)
          : []),
      ].filter(Boolean),
    ),
  ];

  const where: Prisma.ProductWhereInput = {
    isDeleted: false,
    isActive: true,
    status: ProductStatus.APPROVED,
    isHiddenByAdmin: false,
    category: { isDeleted: false, isActive: true },
    seller: { isDeleted: false, isActive: true },
    ...(uniqueCategoryIds.length
      ? { categoryId: { in: uniqueCategoryIds } }
      : {}),
    ...(sellerId ? { sellerId } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(inStock
      ? {
          variants: {
            some: { isActive: true, stock: { gt: 0 } },
          },
        }
      : {}),
    ...(featured ? { isFeatured: true } : {}),
  };

  const hasAdvancedFilter =
    minPrice !== undefined ||
    maxPrice !== undefined ||
    Boolean(onSale) ||
    sort === "price_asc" ||
    sort === "price_desc";

  const orderBy: Prisma.ProductOrderByWithRelationInput =
    sort === "name" ? { name: "asc" } : { createdAt: "desc" };

  if (!hasAdvancedFilter) {
    const [items, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: productInclude,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.product.count({ where }),
    ]);

    return {
      items: items.map(withPriceRange),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  // Effective-price / on-sale aware filtering (weekly discounts included).
  const candidates = await prisma.product.findMany({
    where,
    include: productInclude,
    orderBy,
    take: 500,
  });

  const mapped = candidates
    .map(withPriceRange)
    .filter((product) => {
      if (
        minPrice !== undefined &&
        (product.maxPrice == null || product.maxPrice < minPrice)
      ) {
        return false;
      }

      if (
        maxPrice !== undefined &&
        (product.minPrice == null || product.minPrice > maxPrice)
      ) {
        return false;
      }

      if (onSale) {
        const hasDiscount = product.variants.some(
          (variant) =>
            variant.discountPercent > 0 ||
            (variant.mrp != null && variant.mrp > variant.price),
        );

        if (!hasDiscount) {
          return false;
        }
      }

      return true;
    });

  if (sort === "price_asc") {
    mapped.sort(
      (first, second) =>
        (first.minPrice ?? Number.POSITIVE_INFINITY) -
        (second.minPrice ?? Number.POSITIVE_INFINITY),
    );
  } else if (sort === "price_desc") {
    mapped.sort(
      (first, second) =>
        (second.maxPrice ?? Number.NEGATIVE_INFINITY) -
        (first.maxPrice ?? Number.NEGATIVE_INFINITY),
    );
  }

  const total = mapped.length;

  return {
    items: mapped.slice((page - 1) * limit, page * limit),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const getPublicProductBySlug = async (slug: string) => {
  const product = await prisma.product.findFirst({
    where: {
      slug,
      isDeleted: false,
      isActive: true,
      status: ProductStatus.APPROVED,
      isHiddenByAdmin: false,
      category: { isDeleted: false, isActive: true },
      seller: { isDeleted: false, isActive: true },
    },
    include: productInclude,
  });

  if (!product) {
    throw new AppError(404, "Product not found");
  }

  return withPriceRange(product);
};

const getLowestPrice = async () => {
  const variant = await prisma.productVariant.findFirst({
    where: {
      isActive: true,
      stock: { gt: 0 },
      product: {
        isDeleted: false,
        isActive: true,
        status: ProductStatus.APPROVED,
        isHiddenByAdmin: false,
        category: { isDeleted: false, isActive: true },
        seller: { isDeleted: false, isActive: true },
      },
    },
    orderBy: { price: "asc" },
    select: { price: true },
  });

  return { lowestPrice: variant?.price ?? null };
};

export const ProductService = {
  createProduct,
  updateProduct,
  updateProductStock,
  getMyProducts,
  getMyProductById,
  deleteMyProduct,
  getAdminProducts,
  approveProduct,
  rejectProduct,
  setProductFeatured,
  setProductVisibility,
  getPublicProducts,
  getPublicProductBySlug,
  getLowestPrice,
};
