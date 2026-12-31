import { Prisma } from "../../../generated/prisma/client.js";
import { ProductStatus } from "../../../generated/prisma/enums.js";
import { deleteFileFromCloudinary } from "../../config/cloudinary.config.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../shared/AppError.js";
import { createUniqueSlug } from "../../utils/slug.js";
import {
  ICreateCategoryPayload,
  IUpdateCategoryPayload,
} from "./category.interface.js";

const adminProductWhere: Prisma.ProductWhereInput = {
  isDeleted: false,
};

const publicProductWhere: Prisma.ProductWhereInput = {
  isDeleted: false,
  isActive: true,
  isHiddenByAdmin: false,
  status: ProductStatus.APPROVED,
};

const mapCategory = <T extends { _count: { products: number } }>(
  category: T,
) => {
  const { _count, ...rest } = category;
  return { ...rest, quantity: _count.products };
};

const createCategory = async (payload: ICreateCategoryPayload) => {
  const nameTaken = await prisma.category.findUnique({
    where: { name: payload.name },
  });

  if (nameTaken) {
    throw new AppError(409, "Category with this name already exists");
  }

  if (payload.parentId) {
    const parent = await prisma.category.findUnique({
      where: { id: payload.parentId },
    });

    if (!parent || parent.isDeleted) {
      throw new AppError(404, "Parent category not found");
    }
  }

  const slug = await createUniqueSlug(payload.name, async (candidate) => {
    const existing = await prisma.category.findUnique({
      where: { slug: candidate },
    });
    return Boolean(existing);
  });

  const category = await prisma.category.create({
    data: {
      name: payload.name,
      nameBn: payload.nameBn || null,
      slug,
      description: payload.description,
      descriptionBn: payload.descriptionBn || null,
      image: payload.image,
      icon: payload.icon,
      parentId: payload.parentId,
      sortOrder: payload.sortOrder ?? 0,
      isActive: payload.isActive ?? true,
    },
  });

  return { ...category, quantity: 0 };
};

const listCategories = async (options: {
  tree?: boolean;
  includeInactive?: boolean;
  forAdmin?: boolean;
}) => {
  const productWhere = options.forAdmin
    ? adminProductWhere
    : publicProductWhere;

  const rows = await prisma.category.findMany({
    where: {
      isDeleted: false,
      ...(options.includeInactive ? {} : { isActive: true }),
    },
    include: {
      _count: {
        select: {
          products: { where: productWhere },
        },
      },
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });

  const categories = rows.map(mapCategory);

  if (!options.tree) {
    return categories;
  }

  type CategoryNode = (typeof categories)[number] & {
    children: CategoryNode[];
  };

  const nodes = new Map<string, CategoryNode>();

  for (const category of categories) {
    nodes.set(category.id, { ...category, children: [] });
  }

  const roots: CategoryNode[] = [];

  for (const node of nodes.values()) {
    if (node.parentId) {
      const parent = nodes.get(node.parentId);
      if (parent) {
        parent.children.push(node);
        continue;
      }
    }
    roots.push(node);
  }

  return roots;
};

const getTopCategories = async (limit: number) => {
  const categories = await listCategories({ forAdmin: false });

  if (!Array.isArray(categories)) {
    return [];
  }

  return [...categories]
    .sort(
      (first, second) =>
        second.quantity - first.quantity ||
        first.sortOrder - second.sortOrder ||
        first.name.localeCompare(second.name),
    )
    .slice(0, limit);
};

const getCategoryBySlug = async (slug: string) => {
  const category = await prisma.category.findFirst({
    where: {
      slug,
      isDeleted: false,
      isActive: true,
    },
    include: {
      children: {
        where: { isDeleted: false, isActive: true },
        orderBy: { sortOrder: "asc" },
      },
      _count: {
        select: {
          products: { where: publicProductWhere },
        },
      },
    },
  });

  if (!category) {
    throw new AppError(404, "Category not found");
  }

  const { _count, ...rest } = category;

  return { ...rest, quantity: _count.products };
};

const getCategoryById = async (id: string) => {
  const category = await prisma.category.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          products: { where: adminProductWhere },
        },
      },
    },
  });

  if (!category || category.isDeleted) {
    throw new AppError(404, "Category not found");
  }

  return mapCategory(category);
};

const updateCategory = async (id: string, payload: IUpdateCategoryPayload) => {
  const category = await prisma.category.findUnique({ where: { id } });

  if (!category || category.isDeleted) {
    throw new AppError(404, "Category not found");
  }

  let nextSlug: string | undefined;

  if (payload.name && payload.name !== category.name) {
    const nameTaken = await prisma.category.findFirst({
      where: { name: payload.name, NOT: { id } },
    });

    if (nameTaken) {
      throw new AppError(409, "Category with this name already exists");
    }

    // Keep the public slug in sync when an admin renames a category so
    // routes like /shop?category=beverages do not keep using the old slug.
    nextSlug = await createUniqueSlug(payload.name, async (candidate) => {
      const existing = await prisma.category.findFirst({
        where: { slug: candidate, NOT: { id } },
        select: { id: true },
      });
      return Boolean(existing);
    });
  }

  if (payload.parentId) {
    if (payload.parentId === id) {
      throw new AppError(400, "A category cannot be its own parent");
    }

    const parent = await prisma.category.findUnique({
      where: { id: payload.parentId },
    });

    if (!parent || parent.isDeleted) {
      throw new AppError(404, "Parent category not found");
    }
  }

  const normalizedPayload = {
    ...payload,
    ...(payload.nameBn !== undefined
      ? { nameBn: payload.nameBn.trim() || null }
      : {}),
    ...(payload.descriptionBn !== undefined
      ? { descriptionBn: payload.descriptionBn.trim() || null }
      : {}),
  };

  const updated = await prisma.category.update({
    where: { id },
    data: nextSlug
      ? { ...normalizedPayload, slug: nextSlug }
      : normalizedPayload,
    include: {
      _count: {
        select: {
          products: { where: adminProductWhere },
        },
      },
    },
  });

  // If the image was replaced or cleared, remove the old file from Cloudinary.
  if (
    payload.image !== undefined &&
    category.image &&
    payload.image !== category.image
  ) {
    try {
      await deleteFileFromCloudinary(category.image);
    } catch (error) {
      console.error("Failed to delete category image from Cloudinary", error);
    }
  }

  return mapCategory(updated);
};

const deleteCategory = async (id: string) => {
  const category = await prisma.category.findUnique({ where: { id } });

  if (!category || category.isDeleted) {
    throw new AppError(404, "Category not found");
  }

  const productCount = await prisma.product.count({
    where: { categoryId: id, isDeleted: false },
  });

  if (productCount > 0) {
    throw new AppError(
      409,
      "Cannot delete a category that still has products. Move or delete the products first.",
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.category.updateMany({
      where: { parentId: id },
      data: { parentId: null },
    });

    await tx.category.update({
      where: { id },
      data: {
        isDeleted: true,
        isActive: false,
        deletedAt: new Date(),
      },
    });
  });

  if (category.image) {
    try {
      await deleteFileFromCloudinary(category.image);
    } catch (error) {
      console.error("Failed to delete category image from Cloudinary", error);
    }
  }

  return { message: "Category deleted successfully" };
};

export const CategoryService = {
  createCategory,
  listCategories,
  getTopCategories,
  getCategoryBySlug,
  getCategoryById,
  updateCategory,
  deleteCategory,
};
