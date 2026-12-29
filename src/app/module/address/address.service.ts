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
    take: 1,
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

  // A customer keeps exactly one delivery address. Saving again updates that
  // same record instead of creating a second address.
  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.address.findFirst({
        where: { customerId: customer.id, isDeleted: false },
        orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      });

      const data = {
        fullName: payload.fullName,
        phone: payload.phone,
        addressLine1: payload.addressLine1,
        addressLine2: null,
        label: null,
        city: payload.city,
        state: payload.state ?? null,
        postalCode: payload.postalCode ?? null,
        country: payload.country ?? "Bangladesh",
        isDefault: true,
      };

      if (existing) {
        // Soft-delete any extra legacy duplicate rows so only one active
        // address remains for the customer.
        await tx.address.updateMany({
          where: {
            customerId: customer.id,
            isDeleted: false,
            NOT: { id: existing.id },
          },
          data: { isDeleted: true, isDefault: false },
        });

        return tx.address.update({
          where: { id: existing.id },
          data,
        });
      }

      return tx.address.create({
        data: {
          customerId: customer.id,
          ...data,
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
