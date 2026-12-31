import { Prisma } from "../../../generated/prisma/client.js";
import {
  OfferStatus,
  ProductEventType,
  ProductStatus,
  SellerOrderStatus,
} from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { deleteFileFromCloudinary } from "../../config/cloudinary.config.js";
import { AppError } from "../../shared/AppError.js";
import { createUniqueSlug } from "../../utils/slug.js";
import {
  applyOfferToPrice,
  pickActiveOffer,
  serializeOffer,
} from "../weekly-discount/weekly-discount.utils.js";
import {
  ICreateProductPayload,
  IListAdminProductsQuery,
  IListMyProductsQuery,
  IListProductsQuery,
  IUpdateProductPayload,
  IUpdateProductStockPayload,
} from "./product.interface.js";

const productInclude = {
  variants: { orderBy: { createdAt: "asc" } },
  images: { orderBy: { sortOrder: "asc" } },
  category: { select: { id: true, name: true, nameBn: true, slug: true } },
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

type ProductVariantRow = ProductWithRelations["variants"][number];

const isCloudinaryUrl = (url?: string | null) =>
  Boolean(url && url.includes("res.cloudinary.com"));

const cleanupCloudinaryImages = async (urls: string[]) => {
  for (const url of urls) {
    if (!isCloudinaryUrl(url)) continue;

    try {
      await deleteFileFromCloudinary(url);
    } catch (error) {
      console.error("Product image cleanup failed", error);
    }
  }
};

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
  const activeVariants: ProductVariantRow[] = product.variants.filter(
    (variant) => variant.isActive,
  );
  const activeOffer = pickActiveOffer(product.weeklyDiscounts);
  const variants = activeVariants.map((variant) => {
    const pricing = applyOfferToPrice(variant.price, activeOffer);
    const {
      sku: _sku,
      productId: _productId,
      createdAt: _createdAt,
      updatedAt: _updatedAt,
      ...publicVariant
    } = variant;

    return {
      ...publicVariant,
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
  const {
    reviews,
    weeklyDiscounts: _weeklyDiscounts,
    isDeleted: _isDeleted,
    deletedAt: _deletedAt,
    isHiddenByAdmin: _isHiddenByAdmin,
    isFeatured: _isFeatured,
    rejectionReason: _rejectionReason,
    reviewedById: _reviewedById,
    reviewedAt: _reviewedAt,
    images,
    ...rest
  } = product;

  return {
    ...rest,
    images: images.map((image) => ({
      id: image.id,
      url: image.url,
      isPrimary: image.isPrimary,
      sortOrder: image.sortOrder,
    })),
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
  const { reviews, weeklyDiscounts: _weeklyDiscounts, ...rest } = product;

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

  const created = await prisma.product.create({
    data: {
      name: payload.name,
      nameBn: payload.nameBn?.trim() || null,
      description: payload.description,
      descriptionBn: payload.descriptionBn?.trim() || null,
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
          isDefault: true,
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

  return withPriceSummary(created);
};

const updateProduct = async (
  userId: string,
  productId: string,
  payload: IUpdateProductPayload,
) => {
  const seller = await getActiveSeller(userId);
  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: { images: { select: { url: true } } },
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
              isDefault: true,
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
            isDefault: true,
          })),
      }
    : undefined;

  const removedImageUrls =
    payload.images !== undefined
      ? product.images
          .map((image) => image.url)
          .filter((url) => !payload.images?.includes(url))
      : [];

  const updated = await prisma.product.update({
    where: { id: productId },
    data: {
      ...(payload.name !== undefined ? { name: payload.name } : {}),
      ...(payload.nameBn !== undefined
        ? { nameBn: payload.nameBn?.trim() || null }
        : {}),
      ...(payload.description !== undefined
        ? { description: payload.description }
        : {}),
      ...(payload.descriptionBn !== undefined
        ? { descriptionBn: payload.descriptionBn?.trim() || null }
        : {}),
      ...(payload.specifications !== undefined
        ? { specifications: payload.specifications }
        : {}),
      ...(payload.benefits !== undefined ? { benefits: payload.benefits } : {}),
      ...(payload.instructions !== undefined
        ? { instructions: payload.instructions }
        : {}),
      ...(payload.details !== undefined ? { details: payload.details } : {}),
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
      ...(payload.cutType !== undefined ? { cutType: payload.cutType } : {}),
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
      ...(payload.isHalal !== undefined ? { isHalal: payload.isHalal } : {}),
      ...(payload.ingredients !== undefined
        ? { ingredients: payload.ingredients }
        : {}),
      ...(payload.allergenInfo !== undefined
        ? { allergenInfo: payload.allergenInfo }
        : {}),
      ...(payload.nutritionInfo !== undefined
        ? { nutritionInfo: payload.nutritionInfo }
        : {}),
      ...(payload.volume !== undefined ? { volume: payload.volume } : {}),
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
      ...(payload.isActive !== undefined ? { isActive: payload.isActive } : {}),
      ...(payload.isActive === false ? { isFeatured: false } : {}),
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

  if (removedImageUrls.length > 0) {
    await cleanupCloudinaryImages(removedImageUrls);
  }

  return withPriceSummary(updated);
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

const getMyProducts = async (userId: string, query: IListMyProductsQuery) => {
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
            { nameBn: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
            { descriptionBn: { contains: search, mode: "insensitive" } },
            { brand: { contains: search, mode: "insensitive" } },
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
    include: { images: { select: { url: true } } },
  });

  if (!product) {
    throw new AppError(404, "Product not found");
  }

  await prisma.product.update({
    where: { id: productId },
    data: {
      isDeleted: true,
      isActive: false,
      isFeatured: false,
      deletedAt: new Date(),
    },
  });

  await cleanupCloudinaryImages(product.images.map((image) => image.url));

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
            { nameBn: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
            { descriptionBn: { contains: search, mode: "insensitive" } },
            { brand: { contains: search, mode: "insensitive" } },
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

const setProductFeatured = async (productId: string, isFeatured: boolean) => {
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

const setProductVisibility = async (productId: string, hidden: boolean) => {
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

const attachProductMetrics = async <T extends { id: string }>(
  products: T[],
) => {
  if (products.length === 0) return [];

  const ids = products.map((product) => product.id);
  const since30Days = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const since7Days = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [salesRows, eventRows] = await Promise.all([
    prisma.orderItem.groupBy({
      by: ["productId"],
      where: {
        productId: { in: ids },
        createdAt: { gte: since30Days },
        sellerOrder: { status: { not: SellerOrderStatus.CANCELLED } },
      },
      _sum: { quantity: true },
    }),
    prisma.productEvent.groupBy({
      by: ["productId"],
      where: {
        productId: { in: ids },
        createdAt: { gte: since7Days },
      },
      _count: { _all: true },
    }),
  ]);

  const soldMap = new Map<string, number>();
  for (const row of salesRows) {
    if (row.productId) soldMap.set(row.productId, row._sum.quantity ?? 0);
  }

  const interestMap = new Map<string, number>();
  for (const row of eventRows) {
    if (row.productId) interestMap.set(row.productId, row._count._all);
  }

  return products.map((product) => ({
    ...product,
    soldCount: soldMap.get(product.id) ?? 0,
    interestCount: interestMap.get(product.id) ?? 0,
  }));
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
            { nameBn: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
            { descriptionBn: { contains: search, mode: "insensitive" } },
            { brand: { contains: search, mode: "insensitive" } },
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
      items: await attachProductMetrics(items.map(withPriceRange)),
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

  const mapped = candidates.map(withPriceRange).filter((product) => {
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
    items: await attachProductMetrics(
      mapped.slice((page - 1) * limit, page * limit),
    ),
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

  const withPricing = withPriceRange(product);
  const [withMetrics] = await attachProductMetrics([withPricing]);
  return withMetrics ?? withPricing;
};

const publicInStockWhere: Prisma.ProductWhereInput = {
  isDeleted: false,
  isActive: true,
  status: ProductStatus.APPROVED,
  isHiddenByAdmin: false,
  category: { isDeleted: false, isActive: true },
  seller: { isDeleted: false, isActive: true },
  variants: { some: { isActive: true, stock: { gt: 0 } } },
};

const pickDiverseProducts = <T extends { category: { id: string } }>(
  products: T[],
  limit: number,
  maxPerCategory = 2,
) => {
  const picked: T[] = [];
  const remaining: T[] = [];
  const categoryCounts = new Map<string, number>();

  for (const product of products) {
    const count = categoryCounts.get(product.category.id) ?? 0;

    if (picked.length < limit && count < maxPerCategory) {
      picked.push(product);
      categoryCounts.set(product.category.id, count + 1);
    } else {
      remaining.push(product);
    }
  }

  for (const product of remaining) {
    if (picked.length >= limit) break;
    picked.push(product);
  }

  return picked;
};

const getPopularFallbackProducts = async (
  excludeIds: string[],
  limit: number,
) => {
  if (limit <= 0) return [];

  const products = await prisma.product.findMany({
    where: {
      ...publicInStockWhere,
      ...(excludeIds.length ? { id: { notIn: excludeIds } } : {}),
    },
    include: productInclude,
    orderBy: { createdAt: "desc" },
    take: 40,
  });

  return products
    .map(withPriceRange)
    .sort(
      (first, second) =>
        (second.averageRating ?? 0) - (first.averageRating ?? 0) ||
        (second.reviewCount ?? 0) - (first.reviewCount ?? 0),
    )
    .slice(0, limit);
};

/**
 * Best Selling: highest quantity sold in non-cancelled orders over the last
 * 30 days. Falls back to highly rated in-stock products when order history is
 * still sparse.
 */
const getBestSellingProducts = async (limit = 5) => {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const salesRows = await prisma.orderItem.groupBy({
    by: ["productId"],
    where: {
      productId: { not: null },
      createdAt: { gte: since },
      sellerOrder: { status: { not: SellerOrderStatus.CANCELLED } },
    },
    _sum: { quantity: true },
    orderBy: { _sum: { quantity: "desc" } },
    take: 60,
  });

  const salesMap = new Map<string, number>();
  for (const row of salesRows) {
    if (row.productId) {
      salesMap.set(row.productId, row._sum.quantity ?? 0);
    }
  }

  const ids = [...salesMap.keys()];
  const products = ids.length
    ? await prisma.product.findMany({
        where: { ...publicInStockWhere, id: { in: ids } },
        include: productInclude,
      })
    : [];

  const ranked = products
    .map((product) => ({
      ...withPriceRange(product),
      soldCount: salesMap.get(product.id) ?? 0,
    }))
    .sort(
      (first, second) =>
        second.soldCount - first.soldCount ||
        (second.averageRating ?? 0) - (first.averageRating ?? 0),
    );

  const picked = pickDiverseProducts(ranked, limit);

  if (picked.length < limit) {
    const fallback = await getPopularFallbackProducts(
      picked.map((product) => product.id),
      limit - picked.length,
    );
    picked.push(...fallback.map((product) => ({ ...product, soldCount: 0 })));
  }

  return picked.slice(0, limit);
};

/**
 * Trending: products gaining momentum over the last 7 days compared with the
 * previous week. Signals: recent sales (with growth), page views, wishlist
 * adds, cart adds, recent reviews and a small boost for new arrivals.
 */
const getTrendingProducts = async (limit = 8) => {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const twoWeeksAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

  const [recentSalesRows, previousSalesRows, eventRows, reviewRows] =
    await Promise.all([
      prisma.orderItem.groupBy({
        by: ["productId"],
        where: {
          productId: { not: null },
          createdAt: { gte: weekAgo },
          sellerOrder: { status: { not: SellerOrderStatus.CANCELLED } },
        },
        _sum: { quantity: true },
      }),
      prisma.orderItem.groupBy({
        by: ["productId"],
        where: {
          productId: { not: null },
          createdAt: { gte: twoWeeksAgo, lt: weekAgo },
          sellerOrder: { status: { not: SellerOrderStatus.CANCELLED } },
        },
        _sum: { quantity: true },
      }),
      prisma.productEvent.groupBy({
        by: ["productId", "type"],
        where: {
          productId: { not: null },
          createdAt: { gte: weekAgo },
        },
        _count: { _all: true },
      }),
      prisma.review.groupBy({
        by: ["productId"],
        where: { isVisible: true, createdAt: { gte: weekAgo } },
        _count: { _all: true },
      }),
    ]);

  const recentSales = new Map<string, number>();
  for (const row of recentSalesRows) {
    if (row.productId) recentSales.set(row.productId, row._sum.quantity ?? 0);
  }

  const previousSales = new Map<string, number>();
  for (const row of previousSalesRows) {
    if (row.productId) previousSales.set(row.productId, row._sum.quantity ?? 0);
  }

  const events = new Map<
    string,
    { views: number; cartAdds: number; wishlistAdds: number }
  >();
  for (const row of eventRows) {
    if (!row.productId) continue;

    const entry = events.get(row.productId) ?? {
      views: 0,
      cartAdds: 0,
      wishlistAdds: 0,
    };
    const count = row._count._all;

    if (row.type === ProductEventType.VIEW) entry.views += count;
    else if (row.type === ProductEventType.CART_ADD) entry.cartAdds += count;
    else if (row.type === ProductEventType.WISHLIST_ADD) {
      entry.wishlistAdds += count;
    }

    events.set(row.productId, entry);
  }

  const recentReviews = new Map<string, number>();
  for (const row of reviewRows) {
    if (row.productId) recentReviews.set(row.productId, row._count._all);
  }

  const candidateIds = new Set([
    ...recentSales.keys(),
    ...previousSales.keys(),
    ...events.keys(),
    ...recentReviews.keys(),
  ]);

  if (candidateIds.size === 0) {
    const fallback = await getPopularFallbackProducts([], limit);
    return fallback.map((product) => ({ ...product, trendScore: 0 }));
  }

  const products = await prisma.product.findMany({
    where: { ...publicInStockWhere, id: { in: [...candidateIds] } },
    include: productInclude,
  });

  const scored = products
    .map((product) => {
      const recent = recentSales.get(product.id) ?? 0;
      const previous = previousSales.get(product.id) ?? 0;
      const eventStats = events.get(product.id) ?? {
        views: 0,
        cartAdds: 0,
        wishlistAdds: 0,
      };
      const reviews = recentReviews.get(product.id) ?? 0;
      const growth =
        previous > 0
          ? Math.max(0, (recent - previous) / previous)
          : recent > 0
            ? 1
            : 0;
      const isNewArrival =
        now.getTime() - new Date(product.createdAt).getTime() <=
        14 * 24 * 60 * 60 * 1000
          ? 1
          : 0;

      const activity =
        recent * 5 +
        eventStats.views +
        eventStats.cartAdds * 2 +
        eventStats.wishlistAdds * 2 +
        reviews * 3;

      const trendScore =
        recent * 5 +
        Math.min(growth, 3) * 4 +
        eventStats.views * 0.25 +
        eventStats.cartAdds * 1.5 +
        eventStats.wishlistAdds * 1.5 +
        reviews * 3 +
        isNewArrival * 0.75;

      return {
        ...withPriceRange(product),
        trendScore: Math.round(trendScore * 100) / 100,
        activity,
      };
    })
    .filter((product) => product.activity >= 5)
    .sort(
      (first, second) =>
        second.trendScore - first.trendScore ||
        (second.averageRating ?? 0) - (first.averageRating ?? 0) ||
        (second.reviewCount ?? 0) - (first.reviewCount ?? 0),
    );

  const picked = pickDiverseProducts(scored, limit);

  if (picked.length < limit) {
    const fallback = await getPopularFallbackProducts(
      picked.map((product) => product.id),
      limit - picked.length,
    );
    picked.push(
      ...fallback.map((product) => ({
        ...product,
        trendScore: 0,
        activity: 0,
      })),
    );
  }

  return picked.slice(0, limit).map(({ activity: _activity, ...product }) => product);
};

const trackProductEvent = async (
  productId: string,
  type: "VIEW" | "WISHLIST_ADD",
) => {
  const product = await prisma.product.findFirst({
    where: { ...publicInStockWhere, id: productId },
    select: { id: true },
  });

  if (!product) {
    throw new AppError(404, "Product not found");
  }

  await prisma.productEvent.create({
    data: {
      productId: product.id,
      type: type as ProductEventType,
    },
  });

  return { tracked: true };
};

const getLowestPrice = async () => {
  const now = new Date();

  const variants = await prisma.productVariant.findMany({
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
    select: {
      price: true,
      product: {
        select: {
          weeklyDiscounts: {
            where: { status: OfferStatus.APPROVED, isActive: true },
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              discountType: true,
              discountValue: true,
              startAt: true,
              endAt: true,
              status: true,
              isActive: true,
            },
          },
        },
      },
    },
  });

  let lowestPrice: number | null = null;

  for (const variant of variants) {
    const activeOffer = pickActiveOffer(
      variant.product.weeklyDiscounts,
      now,
    );
    const pricing = applyOfferToPrice(variant.price, activeOffer);

    if (lowestPrice === null || pricing.effectivePrice < lowestPrice) {
      lowestPrice = pricing.effectivePrice;
    }
  }

  return { lowestPrice };
};

export const ProductService = {
  createProduct,
  updateProduct,
  updateProductStock,
  getMyProducts,
  getMyProductById,
  deleteMyProduct,
  getAdminProducts,
  setProductFeatured,
  setProductVisibility,
  getPublicProducts,
  getPublicProductBySlug,
  getLowestPrice,
  getBestSellingProducts,
  getTrendingProducts,
  trackProductEvent,
};
