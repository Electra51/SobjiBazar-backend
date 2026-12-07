import { Role } from "../../../generated/prisma/client";
import { auth } from "../../lib/auth";
import { prisma } from "../../lib/prisma";
import { ICreateSeller } from "./user.interface";

const createSeller = async (payload: ICreateSeller) => {
  const userExists = await prisma.user.findUnique({
    where: {
      email: payload.seller.email,
    },
  });
  if (userExists) {
    throw new Error("User already exists with this email");
  }

  const userData = await auth.api.signInEmail({
    body: {
      email: payload.seller.email,
      password: payload.password,
      name: payload.seller.name,
      role: Role.SELLER,
      needPasswordChange: true,
    },
  });
};
export const UserService = {
  createSeller,
};
