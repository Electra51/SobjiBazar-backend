import { Prisma } from "../../../generated/prisma/client.js";
import {
  ApplicationStatus,
  ProductStatus,
  UserStatus,
} from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../shared/AppError.js";
import {
  IListUsersQuery,
  IUpdateUserStatusPayload,
} from "./admin.interface.js";

const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  emailVerified: true,
  createdAt: true,
} as const;

const getDashboardStats = async () => {
  const [
    users,
    customers,
    sellers,
    pendingSellerApplications,
    pendingProducts,
    hiddenProducts,
    approvedProducts,
    rejectedProducts,
    categories,
    recentPendingProducts,
    recentHiddenProducts,
    recentSellerApplications,
  ] = await Promise.all([
    prisma.user.count({ where: { isDeleted: false } }),
    prisma.customer.count({ where: { isDeleted: false } }),
    prisma.seller.count({ where: { isDeleted: false } }),
    prisma.sellerApplication.count({
      where: { status: ApplicationStatus.PENDING },
    }),
    prisma.product.count({
      where: { status: ProductStatus.PENDING, isDeleted: false },
    }),
    prisma.product.count({
      where: { isHiddenByAdmin: true, isDeleted: false },
    }),
    prisma.product.count({
      where: { status: ProductStatus.APPROVED, isDeleted: false },
    }),
    prisma.product.count({
      where: { status: ProductStatus.REJECTED, isDeleted: false },
    }),
    prisma.category.count({ where: { isDeleted: false } }),
    prisma.product.findMany({
      where: { status: ProductStatus.PENDING, isDeleted: false },
      select: {
        id: true,
        name: true,
        createdAt: true,
        seller: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.product.findMany({
      where: { isHiddenByAdmin: true, isDeleted: false },
      select: {
        id: true,
        name: true,
        createdAt: true,
        updatedAt: true,
        seller: { select: { id: true, name: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),
    prisma.sellerApplication.findMany({
      where: { status: ApplicationStatus.PENDING },
      select: {
        id: true,
        storeName: true,
        createdAt: true,
        user: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ]);

  return {
    counts: {
      users,
      customers,
      sellers,
      pendingSellerApplications,
      pendingProducts,
      hiddenProducts,
      approvedProducts,
      rejectedProducts,
      categories,
    },
    recentPendingProducts,
    recentHiddenProducts,
    recentSellerApplications,
  };
};

const listUsers = async (query: IListUsersQuery) => {
  const { page, limit, role, status: userStatus, search } = query;

  const where: Prisma.UserWhereInput = {
    isDeleted: false,
    ...(role ? { role } : {}),
    ...(userStatus ? { status: userStatus } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: userSelect,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);

  return {
    items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const updateUserStatus = async (
  targetUserId: string,
  adminId: string,
  payload: IUpdateUserStatusPayload,
) => {
  if (targetUserId === adminId) {
    throw new AppError(400, "You cannot change your own account status");
  }

  const user = await prisma.user.findUnique({
    where: { id: targetUserId },
  });

  if (!user || user.isDeleted) {
    throw new AppError(404, "User not found");
  }

  return prisma.$transaction(async (tx) => {
    const updatedUser = await tx.user.update({
      where: { id: targetUserId },
      data: { status: payload.status },
      select: userSelect,
    });

    if (payload.status === UserStatus.SUSPENDED) {
      await tx.session.deleteMany({ where: { userId: targetUserId } });
    }

    return updatedUser;
  }, { timeout: 20000 });
};

export const AdminService = {
  getDashboardStats,
  listUsers,
  updateUserStatus,
};
