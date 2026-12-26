import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../shared/AppError.js";
import { getOrCreateCustomer } from "../../shared/customer.js";
import {
  ICreateAddressPayload,
  IUpdateAddressPayload,
} from "./address.interface.js";

const listAddresses = async (userId: string) => {
  const customer = await getOrCreateCustomer(userId);

  return prisma.address.findMany({
    where: { customerId: customer.id, isDeleted: false },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });
};

const getAddressById = async (userId: string, addressId: string) => {
  const customer = await getOrCreateCustomer(userId);

  const address = await prisma.address.findFirst({
    where: {
      id: addressId,
      customerId: customer.id,
      isDeleted: false,
    },
  });

  if (!address) {
    throw new AppError(404, "Address not found");
  }

  return address;
};

const createAddress = async (
  userId: string,
  payload: ICreateAddressPayload,
) => {
  const customer = await getOrCreateCustomer(userId);

  const existingCount = await prisma.address.count({
    where: { customerId: customer.id, isDeleted: false },
  });

  const shouldBeDefault = payload.isDefault === true || existingCount === 0;

  return prisma.$transaction(
    async (tx) => {
      if (shouldBeDefault) {
        await tx.address.updateMany({
          where: { customerId: customer.id, isDeleted: false },
          data: { isDefault: false },
        });
      }

      return tx.address.create({
        data: {
          customerId: customer.id,
          ...payload,
          isDefault: shouldBeDefault,
        },
      });
    },
    { timeout: 30_000 },
  );
};

const updateAddress = async (
  userId: string,
  addressId: string,
  payload: IUpdateAddressPayload,
) => {
  const customer = await getOrCreateCustomer(userId);

  const address = await prisma.address.findFirst({
    where: {
      id: addressId,
      customerId: customer.id,
      isDeleted: false,
    },
  });

  if (!address) {
    throw new AppError(404, "Address not found");
  }

  return prisma.$transaction(
    async (tx) => {
      if (payload.isDefault === true) {
        await tx.address.updateMany({
          where: {
            customerId: customer.id,
            isDeleted: false,
            NOT: { id: addressId },
          },
          data: { isDefault: false },
        });
      }

      await tx.address.update({
        where: { id: addressId },
        data: payload,
      });

      if (payload.isDefault === false && address.isDefault) {
        const replacement = await tx.address.findFirst({
          where: {
            customerId: customer.id,
            isDeleted: false,
            NOT: { id: addressId },
          },
          orderBy: { createdAt: "desc" },
        });

        if (replacement) {
          await tx.address.update({
            where: { id: replacement.id },
            data: { isDefault: true },
          });
        } else {
          // Keep at least one default address.
          await tx.address.update({
            where: { id: addressId },
            data: { isDefault: true },
          });
        }
      }

      return tx.address.findUniqueOrThrow({ where: { id: addressId } });
    },
    { timeout: 30_000 },
  );
};

const setDefaultAddress = async (userId: string, addressId: string) => {
  return updateAddress(userId, addressId, { isDefault: true });
};

const deleteAddress = async (userId: string, addressId: string) => {
  const customer = await getOrCreateCustomer(userId);

  const address = await prisma.address.findFirst({
    where: {
      id: addressId,
      customerId: customer.id,
      isDeleted: false,
    },
  });

  if (!address) {
    throw new AppError(404, "Address not found");
  }

  await prisma.$transaction(
    async (tx) => {
      await tx.address.update({
        where: { id: addressId },
        data: { isDeleted: true, isDefault: false },
      });

      if (address.isDefault) {
        const replacement = await tx.address.findFirst({
          where: { customerId: customer.id, isDeleted: false },
          orderBy: { createdAt: "desc" },
        });

        if (replacement) {
          await tx.address.update({
            where: { id: replacement.id },
            data: { isDefault: true },
          });
        }
      }
    },
    { timeout: 30_000 },
  );

  return { message: "Address deleted successfully" };
};

export const AddressService = {
  listAddresses,
  getAddressById,
  createAddress,
  updateAddress,
  setDefaultAddress,
  deleteAddress,
};
