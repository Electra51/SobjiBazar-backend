import { UserStatus } from "../../../generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import { IUpdateSellerPayload } from "./seller.interface";

const getAllSeller = async () => {
  const seller = await prisma.seller.findMany({
    where: {
      isDeleted: false,
    },
    include: {
      user: true,
    },
  });

  return seller;
};

const getSellerById = async (id: string) => {
  const seller = await prisma.seller.findUnique({
    where: {
      id,
      isDeleted: false,
    },
    include: {
      user: true,
    },
  });

  return seller;
};

const updateSeller = async (id: string, payload: IUpdateSellerPayload) => {
  const isSellerExist = await prisma.seller.findUnique({
    where: {
      id,
    },
  });

  if (!isSellerExist) {
    throw new Error("Seller not found");
  }
  const { seller: sellerData } = payload;

  await prisma.$transaction(async (tx) => {
    if (sellerData) {
      await tx.seller.update({
        where: {
          id,
        },
        data: {
          ...sellerData,
        },
      });
    }
  });
  const seller = await getSellerById(id);

  return seller;
};

//soft delete
const deleteSeller = async (id: string) => {
  const isSellerExist = await prisma.seller.findUnique({
    where: { id },
    include: { user: true },
  });

  if (!isSellerExist) {
    throw new Error("Doctor not found");
  }

  await prisma.$transaction(async (tx) => {
    await tx.seller.update({
      where: { id },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
      },
    });

    await tx.user.update({
      where: { id: isSellerExist.userId as string },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
        status: UserStatus.DELETED, // Optional: you may also want to block the user
      },
    });

    await tx.session.deleteMany({
      where: { userId: isSellerExist.userId as string },
    });
  });

  return { message: "Doctor deleted successfully" };
};

export const SellerService = {
  getAllSeller,
  getSellerById,
  updateSeller,
  deleteSeller,
};
