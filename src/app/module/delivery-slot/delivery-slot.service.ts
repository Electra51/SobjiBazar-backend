import { OrderStatus } from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../shared/AppError.js";
import {
  ICreateDeliverySlotPayload,
  IListDeliverySlotsQuery,
  IUpdateDeliverySlotPayload,
} from "./delivery-slot.interface.js";

const parseDate = (date: string) => {
  const parsed = new Date(`${date}T00:00:00.000Z`);

  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(400, "Invalid date");
  }

  return parsed;
};

const listSlots = async (query: IListDeliverySlotsQuery) => {
  const slots = await prisma.deliverySlot.findMany({
    where: query.includeInactive ? {} : { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { startTime: "asc" }],
  });

  if (!query.date) {
    return slots.map((slot) => ({
      ...slot,
      booked: null,
      remaining: null,
    }));
  }

  const deliveryDate = parseDate(query.date);

  const grouped = await prisma.order.groupBy({
    by: ["deliverySlotId"],
    where: {
      deliveryDate,
      deliverySlotId: { not: null },
      status: { not: OrderStatus.CANCELLED },
    },
    _count: { _all: true },
  });

  const bookedMap = new Map(
    grouped.map((entry) => [entry.deliverySlotId, entry._count._all]),
  );

  return slots.map((slot) => {
    const booked = bookedMap.get(slot.id) ?? 0;

    return {
      ...slot,
      booked,
      remaining: Math.max(0, slot.capacity - booked),
    };
  });
};

const getSlotById = async (id: string) => {
  const slot = await prisma.deliverySlot.findUnique({ where: { id } });

  if (!slot) {
    throw new AppError(404, "Delivery slot not found");
  }

  return slot;
};

const createSlot = async (payload: ICreateDeliverySlotPayload) => {
  return prisma.deliverySlot.create({
    data: {
      label: payload.label,
      startTime: payload.startTime,
      endTime: payload.endTime,
      capacity: payload.capacity ?? 50,
      isActive: payload.isActive ?? true,
      sortOrder: payload.sortOrder ?? 0,
    },
  });
};

const updateSlot = async (id: string, payload: IUpdateDeliverySlotPayload) => {
  const slot = await prisma.deliverySlot.findUnique({ where: { id } });

  if (!slot) {
    throw new AppError(404, "Delivery slot not found");
  }

  const startTime = payload.startTime ?? slot.startTime;
  const endTime = payload.endTime ?? slot.endTime;

  if (startTime >= endTime) {
    throw new AppError(400, "startTime must be before endTime");
  }

  return prisma.deliverySlot.update({
    where: { id },
    data: payload,
  });
};

const deactivateSlot = async (id: string) => {
  const slot = await prisma.deliverySlot.findUnique({ where: { id } });

  if (!slot) {
    throw new AppError(404, "Delivery slot not found");
  }

  await prisma.deliverySlot.update({
    where: { id },
    data: { isActive: false },
  });

  return { message: "Delivery slot deactivated successfully" };
};

export const DeliverySlotService = {
  listSlots,
  getSlotById,
  createSlot,
  updateSlot,
  deactivateSlot,
};
