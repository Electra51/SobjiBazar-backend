import { prisma } from "../../lib/prisma";
import { AppError } from "../../shared/AppError";
import { createUniqueSlug } from "../../utils/slug";
import {
  ICreateCategoryPayload,
  IUpdateCategoryPayload,
} from "./category.interface";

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

  return prisma.category.create({
    data: {
      name: payload.name,
      slug,
      description: payload.description,
      image: payload.image,
      icon: payload.icon,
      parentId: payload.parentId,
      sortOrder: payload.sortOrder ?? 0,
      isActive: payload.isActive ?? true,
    },
  });
};

const listCategories = async (options: {
  tree?: boolean;
  includeInactive?: boolean;
}) => {
  const categories = await prisma.category.findMany({
    where: {
      isDeleted: false,
      ...(options.includeInactive ? {} : { isActive: true }),
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });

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
    },
  });

  if (!category) {
    throw new AppError(404, "Category not found");
  }

  return category;
};

const getCategoryById = async (id: string) => {
  const category = await prisma.category.findUnique({ where: { id } });

  if (!category || category.isDeleted) {
    throw new AppError(404, "Category not found");
  }

  return category;
};

const updateCategory = async (id: string, payload: IUpdateCategoryPayload) => {
  const category = await prisma.category.findUnique({ where: { id } });

  if (!category || category.isDeleted) {
    throw new AppError(404, "Category not found");
  }

  if (payload.name && payload.name !== category.name) {
    const nameTaken = await prisma.category.findFirst({
      where: { name: payload.name, NOT: { id } },
    });

    if (nameTaken) {
      throw new AppError(409, "Category with this name already exists");
    }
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

  return prisma.category.update({
    where: { id },
    data: payload,
  });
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

  return { message: "Category deleted successfully" };
};

export const CategoryService = {
  createCategory,
  listCategories,
  getCategoryBySlug,
  getCategoryById,
  updateCategory,
  deleteCategory,
};
