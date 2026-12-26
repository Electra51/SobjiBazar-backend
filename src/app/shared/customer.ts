import { prisma } from "../lib/prisma.js";
import { AppError } from "./AppError.js";

export const getOrCreateCustomer = async (userId: string) => {
  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user || user.isDeleted) {
    throw new AppError(404, "User not found");
  }

  const existingByUser = await prisma.customer.findUnique({
    where: { userId },
  });

  if (existingByUser) {
    return existingByUser;
  }

  // A customer row may already exist by email (e.g. seeded/imported data).
  const existingByEmail = await prisma.customer.findUnique({
    where: { email: user.email },
  });

  if (existingByEmail) {
    if (!existingByEmail.userId) {
      return prisma.customer.update({
        where: { id: existingByEmail.id },
        data: { userId },
      });
    }

    throw new AppError(
      409,
      "A customer profile with this email is already linked to another account",
    );
  }

  return prisma.customer.create({
    data: {
      userId,
      name: user.name,
      email: user.email,
    },
  });
};
