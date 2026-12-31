import { Prisma } from "../../../generated/prisma/client.js";
import {
  ApplicationStatus,
  NotificationType,
  Role,
  UserStatus,
} from "../../../generated/prisma/enums.js";
import { auth } from "../../lib/auth.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../shared/AppError.js";
import {
  createNotifications,
  sendNotificationEmail,
} from "../notification/notification.service.js";
import {
  IApplySellerAsGuestPayload,
  IApplySellerPayload,
  IListSellerApplicationsQuery,
  IUpdateSellerPayload,
  IUpdateSellerProfilePayload,
} from "./seller.interface.js";

const storeCategorySelect = {
  select: { id: true, name: true, slug: true },
} as const;

const notifyAdminsOfNewApplication = async (
  storeName: string,
  applicantName: string,
  applicationId: string,
) => {
  try {
    const admins = await prisma.user.findMany({
      where: { role: Role.ADMIN, status: UserStatus.ACTIVE, isDeleted: false },
      select: { id: true },
    });

    await createNotifications(
      admins.map((admin: any) => ({
        userId: admin.id,
        type: NotificationType.SELLER_APPLICATION,
        title: "New seller application",
        message: `${applicantName} applied to open "${storeName}".`,
        data: { applicationId },
      })),
    );
  } catch (error) {
    console.error("Seller application admin notification failed", error);
  }
};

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

  if (!user.isSellerApplicant) {
    throw new AppError(
      403,
      "Customer accounts cannot apply to become a seller. Please sign out and create a new seller account.",
    );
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

  const application = await prisma.sellerApplication.create({
    data: {
      userId,
      ...payload,
    },
    include: {
      storeCategory: storeCategorySelect,
    },
  });

  await notifyAdminsOfNewApplication(
    application.storeName,
    user.name,
    application.id,
  );

  return application;
};

const applyForSellerAsGuest = async (payload: IApplySellerAsGuestPayload) => {
  const email = payload.email.trim().toLowerCase();

  const existingUser = await prisma.user.findUnique({
    where: { email },
    include: { seller: true },
  });

  if (existingUser) {
    if (existingUser.role === Role.SELLER || existingUser.seller) {
      throw new AppError(
        409,
        "An account with this email is already a seller. Please sign in.",
      );
    }

    if (existingUser.role === Role.ADMIN) {
      throw new AppError(
        409,
        "An admin account with this email already exists. Please sign in.",
      );
    }

    const pendingApplication = await prisma.sellerApplication.findFirst({
      where: {
        userId: existingUser.id,
        status: ApplicationStatus.PENDING,
      },
    });

    if (pendingApplication) {
      throw new AppError(
        409,
        "You already have a pending seller application. Please sign in to check its status.",
      );
    }

    throw new AppError(
      409,
      "An account with this email already exists. Please sign in to apply.",
    );
  }

  const signUpResult = await auth.api.signUpEmail({
    body: {
      name: payload.name,
      email,
      password: payload.password,
    },
  });

  if (!signUpResult?.user?.id) {
    throw new AppError(500, "Could not create your account");
  }

  try {
    const result = await prisma.$transaction(
      async (tx: any) => {
        await tx.user.update({
          where: { id: signUpResult.user.id },
          data: { isSellerApplicant: true },
        });

        const customer = await tx.customer.create({
          data: {
            userId: signUpResult.user.id,
            name: payload.name,
            email,
            contactNumber: payload.contactNumber,
          },
        });

        const application = await tx.sellerApplication.create({
          data: {
            userId: signUpResult.user.id,
            storeName: payload.storeName,
            description: payload.description,
            logo: payload.logo,
            contactNumber: payload.contactNumber,
            address: payload.address,
            registrationNumber: payload.registrationNumber,
            nidNumber: payload.nidNumber,
          },
        });

        return { customer, application };
      },
      { timeout: 30_000 },
    );

    return {
      application: result.application,
      account: {
        id: signUpResult.user.id,
        name: payload.name,
        email,
      },
    };
  } catch (error) {
    console.error("Guest seller application failed", error);

    try {
      await prisma.user.delete({ where: { id: signUpResult.user.id } });
    } catch (cleanupError) {
      console.error("Failed to roll back guest seller account", cleanupError);
    }

    throw error;
  }
};

const getMySellerApplication = async (userId: string) => {
  return prisma.sellerApplication.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: {
      storeCategory: storeCategorySelect,
    },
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
        storeCategory: storeCategorySelect,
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
  let applicantEmail: string | null = null;
  let applicantEmailVerified = true;

  const result = await prisma.$transaction(
    async (tx: any) => {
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

      applicantEmail = application.user.email;
      applicantEmailVerified = application.user.emailVerified;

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
          logo: application.logo,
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
    },
    { timeout: 20000 },
  );

  // Guest applicants have not verified their email yet. Send the verification
  // OTP only now that an admin has accepted the application.
  if (applicantEmail && !applicantEmailVerified) {
    try {
      await auth.api.sendVerificationOTP({
        body: {
          email: applicantEmail,
          type: "email-verification",
        },
      });
    } catch (error) {
      console.error("Failed to send seller approval verification OTP", error);
    }
  }

  try {
    const approvalMessage = applicantEmailVerified
      ? `Your store "${result.seller.name}" is now active. Sign in to access your seller dashboard.`
      : `Your store "${result.seller.name}" is approved. Check your email for a verification OTP, verify it, then sign in to access your seller dashboard.`;

    await createNotifications([
      {
        userId: result.application.userId,
        type: NotificationType.SELLER_APPLICATION,
        title: "Seller application approved",
        message: approvalMessage,
        data: { applicationId, sellerId: result.seller.id },
      },
    ]);

    if (applicantEmail) {
      sendNotificationEmail(
        applicantEmail,
        "Seller application approved",
        approvalMessage,
      );
    }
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
  let applicantEmail: string | null = null;

  const result = await prisma.$transaction(
    async (tx: any) => {
      const application = await tx.sellerApplication.findUnique({
        where: { id: applicationId },
        include: { user: { select: { email: true } } },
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

      applicantEmail = application.user.email;

      return tx.sellerApplication.update({
        where: { id: applicationId },
        data: {
          status: ApplicationStatus.REJECTED,
          reviewedById: adminId,
          reviewedAt: new Date(),
          adminNote,
        },
      });
    },
    { timeout: 20000 },
  );

  try {
    const rejectionMessage = adminNote
      ? `Your seller application was rejected: ${adminNote}`
      : "Your seller application was rejected.";

    await createNotifications([
      {
        userId: result.userId,
        type: NotificationType.SELLER_APPLICATION,
        title: "Seller application rejected",
        message: rejectionMessage,
        data: { applicationId },
      },
    ]);

    if (applicantEmail) {
      sendNotificationEmail(
        applicantEmail,
        "Seller application rejected",
        rejectionMessage,
      );
    }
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
    const allowedFields = [
      "name",
      "profilePhoto",
      "contactNumber",
      "address",
      "gender",
      "commissionRate",
      "isActive",
      "vacationMode",
      "minOrderAmount",
    ] as const;

    const data: Record<string, unknown> = {};
    for (const field of allowedFields) {
      if (sellerData[field] !== undefined) {
        data[field] = sellerData[field];
      }
    }

    if (
      data.commissionRate !== undefined &&
      (typeof data.commissionRate !== "number" ||
        data.commissionRate < 0 ||
        data.commissionRate > 100)
    ) {
      throw new AppError(400, "Commission rate must be between 0 and 100");
    }

    await prisma.seller.update({
      where: { id },
      data: data as Prisma.SellerUpdateInput,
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

  await prisma.$transaction(async (tx: any) => {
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
  applyForSellerAsGuest,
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
