import { prisma } from "../../lib/prisma";
import { ICreateSeller } from "./user.interface";

const createSeller = async (payload: ICreateSeller) => {
  const userExists = await prisma.user.findUnique({
    where: {
      email: payload.doctor.email,
    },
  });
  if (userExists) {
    throw new Error("User already exists with this email");
  }
};
