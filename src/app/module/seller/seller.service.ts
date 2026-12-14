import {
  ApplicationStatus,
  NotificationType,
  Role,
  UserStatus,
} from "../../../generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../shared/AppError";
import { createNotifications } from "../notification/notification.service";
import {
  IApplySellerPayload,
  IListSellerApplicationsQuery,
  IUpdateSellerPayload,
  IUpdateSellerProfilePayload,
} from "./seller.interface";

const getMySellerProfile = async (userId: string) => {
  const seller = await prisma.seller.findUnique({
    where: { userId },
    include: { user: true },
  });

  if (!seller || seller.isDeleted) {
    throw new AppError(404, "Seller profile not found");
  }

  return seller;
};

const applyForSeller = async (userId: string, payload: IApplySellerPayload) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { seller: true },
  });

  if (!user) {
    throw new AppError(404, "User not found");
  }

  if (user.isDeleted || user.status === UserStatus.SUSPENDED) {
    throw new AppError(403, "Your account is not active");
  }

  if (user.role === Role.ADMIN) {
    throw new AppError(403, "Admin cannot apply to become a seller");
  }

  if (user.role === Role.SELLER || user.seller) {
    throw new AppError(409, "You are already a seller");
  }

  if (!user.emailVerified) {
    throw new AppError(
      403,
      "Verify your email before applying to become a seller",
    );
  }

  const pendingApplication = await prisma.sellerApplication.findFirst({
    where: {
      userId,
      status: ApplicationStatus.PENDING,
    },
  });

  if (pendingApplication) {
    throw new AppError(409, "You already have a pending seller application");
  }

  return prisma.sellerApplication.create({
    data: {
      userId,
      ...payload,
    },
  });
};

const getMySellerApplication = async (userId: string) => {
  return prisma.sellerApplication.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
};

const getAllSellerApplications = async (
  query: IListSellerApplicationsQuery,
) => {
  const { status: applicationStatus, page, limit } = query;

  const where = applicationStatus
    ? { status: applicationStatus as ApplicationStatus }
    : {};

  const [items, total] = await Promise.all([
    prisma.sellerApplication.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            status: true,
            emailVerified: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.sellerApplication.count({ where }),
  ]);

  return {
    items,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const approveSellerApplication = async (
  applicationId: string,
  adminId: string,
) => {
  const result = await prisma.$transaction(async (tx) => {
    const application = await tx.sellerApplication.findUnique({
      where: { id: applicationId },
      include: {
        user: {
          include: { seller: true },
        },
      },
    });

    if (!application) {
      throw new AppError(404, "Seller application not found");
    }

    if (application.status !== ApplicationStatus.PENDING) {
      throw new AppError(
        409,
        `Application is already ${application.status.toLowerCase()}`,
      );
    }

    if (application.user.role === Role.ADMIN) {
      throw new AppError(403, "Admin cannot become a seller");
    }

    if (application.user.seller) {
      throw new AppError(409, "Seller profile already exists for this user");
    }

    const emailTaken = await tx.seller.findUnique({
      where: { email: application.user.email },
    });

    if (emailTaken) {
      throw new AppError(409, "A seller with this email already exists");
    }

    const seller = await tx.seller.create({
      data: {
        userId: application.userId,
        name: application.storeName,
        email: application.user.email,
        description: application.description,
        contactNumber: application.contactNumber,
        address: application.address,
        registrationNumber: application.registrationNumber,
      },
    });

    await tx.user.update({
      where: { id: application.userId },
      data: { role: Role.SELLER },
    });

    const reviewedApplication = await tx.sellerApplication.update({
      where: { id: applicationId },
      data: {
        status: ApplicationStatus.APPROVED,
        reviewedById: adminId,
        reviewedAt: new Date(),
      },
    });

    return { application: reviewedApplication, seller };
  }, { timeout: 20000 });

  try {
    await createNotifications([
      {
        userId: result.application.userId,
        type: NotificationType.SELLER_APPLICATION,
        title: "Seller application approved",
        message: `Your store "${result.seller.name}" is now active.`,
        data: { applicationId, sellerId: result.seller.id },
      },
    ]);
  } catch (error) {
    console.error("Seller approval notification failed", error);
  }

  return result;
};

const rejectSellerApplication = async (
  applicationId: string,
  adminId: string,
  adminNote?: string,
) => {
  const result = await prisma.$transaction(async (tx) => {
    const application = await tx.sellerApplication.findUnique({
      where: { id: applicationId },
    });

    if (!application) {
      throw new AppError(404, "Seller application not found");
    }

    if (application.status !== ApplicationStatus.PENDING) {
      throw new AppError(
        409,
        `Application is already ${application.status.toLowerCase()}`,
      );
    }

    return tx.sellerApplication.update({
      where: { id: applicationId },
      data: {
        status: ApplicationStatus.REJECTED,
        reviewedById: adminId,
        reviewedAt: new Date(),
        adminNote,
      },
    });
  }, { timeout: 20000 });

  try {
    await createNotifications([
      {
        userId: result.userId,
        type: NotificationType.SELLER_APPLICATION,
        title: "Seller application rejected",
        message: adminNote
          ? `Your seller application was rejected: ${adminNote}`
          : "Your seller application was rejected.",
        data: { applicationId },
      },
    ]);
  } catch (error) {
    console.error("Seller rejection notification failed", error);
  }

  return result;
};

const updateMySellerProfile = async (
  userId: string,
  payload: IUpdateSellerProfilePayload,
) => {
  const seller = await prisma.seller.findUnique({ where: { userId } });

  if (!seller || seller.isDeleted) {
    throw new AppError(404, "Seller profile not found");
  }

  return prisma.seller.update({
    where: { userId },
    data: payload,
  });
};

const getAllSeller = async () => {
  return prisma.seller.findMany({
    where: { isDeleted: false },
    include: { user: true },
    orderBy: { createdAt: "desc" },
  });
};

const getSellerById = async (id: string) => {
  const seller = await prisma.seller.findUnique({
    where: { id },
    include: { user: true },
  });

  if (!seller || seller.isDeleted) {
    throw new AppError(404, "Seller not found");
  }

  return seller;
};

const updateSeller = async (id: string, payload: IUpdateSellerPayload) => {
  const seller = await prisma.seller.findUnique({ where: { id } });

  if (!seller || seller.isDeleted) {
    throw new AppError(404, "Seller not found");
  }

  const { seller: sellerData } = payload;

  if (sellerData) {
    await prisma.seller.update({
      where: { id },
      data: sellerData,
    });
  }

  return getSellerById(id);
};

// soft delete
const deleteSeller = async (id: string) => {
  const seller = await prisma.seller.findUnique({ where: { id } });

  if (!seller || seller.isDeleted) {
    throw new AppError(404, "Seller not found");
  }

  await prisma.$transaction(async (tx) => {
    await tx.seller.update({
      where: { id },
      data: {
        isDeleted: true,
        isActive: false,
        deletedAt: new Date(),
      },
    });

    if (seller.userId) {
      await tx.user.update({
        where: { id: seller.userId },
        data: {
          isDeleted: true,
          deletedAt: new Date(),
          status: UserStatus.SUSPENDED,
        },
      });

      await tx.session.deleteMany({
        where: { userId: seller.userId },
      });
    }
  });

  return { message: "Seller deleted successfully" };
};

export const SellerService = {
  getMySellerProfile,
  applyForSeller,
  getMySellerApplication,
  getAllSellerApplications,
  approveSellerApplication,
  rejectSellerApplication,
  updateMySellerProfile,
  getAllSeller,
  getSellerById,
  updateSeller,
  deleteSeller,
};
