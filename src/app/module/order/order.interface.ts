import { z } from "zod";

const orderStatusValues = [
  "PLACED",
  "CONFIRMED",
  "PACKING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "COMPLETED",
  "CANCELLED",
] as const;

const sellerOrderStatusValues = [
  "PLACED",
  "CONFIRMED",
  "PACKING",
  "READY",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
] as const;

export const placeOrderSchema = z
  .object({
    addressId: z.string().trim().min(1),
    note: z.string().trim().max(500).optional(),
    paymentMethod: z.enum(["COD"]).default("COD"),
    deliverySlotId: z.string().trim().min(1).optional(),
    deliveryDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Delivery date must be YYYY-MM-DD")
      .optional(),
  })
  .refine(
    (data) => Boolean(data.deliverySlotId) === Boolean(data.deliveryDate),
    {
      message: "deliverySlotId and deliveryDate must be provided together",
      path: ["deliveryDate"],
    },
  );

export const listOrdersSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(orderStatusValues).optional(),
});

export const listSellerOrdersSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(sellerOrderStatusValues).optional(),
});

export const listAdminOrdersSchema = listOrdersSchema.extend({
  search: z.string().trim().optional(),
});

export const updateSellerOrderStatusSchema = z.object({
  status: z.enum([
    "CONFIRMED",
    "PACKING",
    "READY",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "CANCELLED",
  ]),
});

export const adminBulkOrderStatusSchema = z.object({
  action: z.enum(["CONFIRM", "OUT_FOR_DELIVERY", "DELIVERED"]),
});

export type IPlaceOrderPayload = z.infer<typeof placeOrderSchema>;
export type IListOrdersQuery = z.infer<typeof listOrdersSchema>;
export type IListSellerOrdersQuery = z.infer<typeof listSellerOrdersSchema>;
export type IListAdminOrdersQuery = z.infer<typeof listAdminOrdersSchema>;
export type IUpdateSellerOrderStatusPayload = z.infer<
  typeof updateSellerOrderStatusSchema
>;
export type IAdminBulkOrderStatusPayload = z.infer<
  typeof adminBulkOrderStatusSchema
>;
