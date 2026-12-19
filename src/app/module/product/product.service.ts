import { Prisma } from "../../../generated/prisma/client";
import {
  NotificationType,
  ProductStatus,
} from "../../../generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../shared/AppError";
import { createUniqueSlug } from "../../utils/slug";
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

const withPriceRange = (product: ProductWithRelations) => {
  const activeVariants = product.variants.filter((variant) => variant.isActive);
  const prices = activeVariants.map((variant) => variant.price);

  return {
    ...product,
    variants: activeVariants,
    minPrice: prices.length ? Math.min(...prices) : null,
    maxPrice: prices.length ? Math.max(...prices) : null,
    primaryImage:
      product.images.find((image) => image.isPrimary)?.url ??
      product.images[0]?.url ??
      null,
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
      slug,
      categoryId: payload.categoryId,
      sellerId: seller.id,
      status: ProductStatus.PENDING,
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
      ...(payload.categoryId !== undefined
        ? { categoryId: payload.categoryId }
        : {}),
      ...(payload.isActive !== undefined
        ? { isActive: payload.isActive }
        : {}),
      status: ProductStatus.PENDING,
      rejectionReason: null,
      reviewedAt: null,
      reviewedById: null,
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
    items,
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

  return product;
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
  const { page, limit, status: productStatus, search, sellerId, categoryId } =
    query;

  const where: Prisma.ProductWhereInput = {
    isDeleted: false,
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
    items,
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

const getPublicProducts = async (query: IListProductsQuery) => {
  const {
    page,
    limit,
    categoryId,
    sellerId,
    search,
    minPrice,
    maxPrice,
    sort,
  } = query;

  const where: Prisma.ProductWhereInput = {
    isDeleted: false,
    isActive: true,
    status: ProductStatus.APPROVED,
    category: { isDeleted: false, isActive: true },
    seller: { isDeleted: false, isActive: true },
    ...(categoryId ? { categoryId } : {}),
    ...(sellerId ? { sellerId } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  if (minPrice !== undefined || maxPrice !== undefined) {
    where.variants = {
      some: {
        isActive: true,
        price: {
          ...(minPrice !== undefined ? { gte: minPrice } : {}),
          ...(maxPrice !== undefined ? { lte: maxPrice } : {}),
        },
      },
    };
  }

  const [items, total] = await Promise.all([
    prisma.product.findMany({
      where,
      include: productInclude,
      orderBy: sort === "name" ? { name: "asc" } : { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.product.count({ where }),
  ]);

  return {
    items: items.map(withPriceRange),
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
  getPublicProducts,
  getPublicProductBySlug,
};
