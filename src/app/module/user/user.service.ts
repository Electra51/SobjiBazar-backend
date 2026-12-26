import { Role } from "../../../generated/prisma/enums.js";
import { auth } from "../../lib/auth.js";
import { prisma } from "../../lib/prisma.js";
import { ICreateSeller } from "./user.interface.js";

const createSeller = async (payload: ICreateSeller) => {
  const { seller, password } = payload;

  const userExists = await prisma.user.findUnique({
    where: {
      email: seller.email,
    },
  });

  if (userExists) {
    throw new Error("User already exists with this email");
  }

  const signUpResult = await auth.api.signUpEmail({
    body: {
      name: seller.name,
      email: seller.email,
      password,
    },
  });

  if (!signUpResult?.user?.id) {
    throw new Error("Seller user creation failed");
  }

  const result = await prisma.$transaction(async (tx: any) => {
    const user = await tx.user.update({
      where: {
        id: signUpResult.user.id,
      },
      data: {
        role: Role.SELLER,
        needPasswordChange: true,
        emailVerified: true,
      },
    });

    const sellerProfile = await tx.seller.create({
      data: {
        userId: user.id,
        name: seller.name,
        email: seller.email,
        contactNumber: seller.contactNumber,
        profilePhoto: seller.profilePhoto,
        address: seller.address,
        registrationNumber: seller.registrationNumber,
        gender: seller.gender,
      },
    });

    return { user, seller: sellerProfile };
  });

  return result;
};

export const UserService = {
  createSeller,
};
