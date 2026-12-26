import { z } from "zod";

const dateSchema = z.coerce.date();

export const createWeeklyDiscountSchema = z.object({
  productId: z.string().trim().min(1),
  discountType: z.enum(["PERCENTAGE", "FIXED"]),
  discountValue: z.number().positive(),
  startAt: dateSchema,
  endAt: dateSchema,
});

export const updateWeeklyDiscountSchema = z.object({
  discountType: z.enum(["PERCENTAGE", "FIXED"]).optional(),
  discountValue: z.number().positive().optional(),
  startAt: dateSchema.optional(),
  endAt: dateSchema.optional(),
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
  isActive: z.boolean().optional(),
  rejectionReason: z.string().trim().max(1000).optional(),
});

export const listPublicWeeklyDiscountsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
  categoryId: z.string().trim().optional(),
  search: z.string().trim().optional(),
  sort: z.enum(["discount", "ending", "price", "newest"]).default("discount"),
});

export const listMyWeeklyDiscountsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
});

export const listAdminWeeklyDiscountsSchema =
  listMyWeeklyDiscountsSchema.extend({
    search: z.string().trim().optional(),
  });

export type ICreateWeeklyDiscountPayload = z.infer<
  typeof createWeeklyDiscountSchema
>;
export type IUpdateWeeklyDiscountPayload = z.infer<
  typeof updateWeeklyDiscountSchema
>;
export type IListPublicWeeklyDiscountsQuery = z.infer<
  typeof listPublicWeeklyDiscountsSchema
>;
export type IListMyWeeklyDiscountsQuery = z.infer<
  typeof listMyWeeklyDiscountsSchema
>;
export type IListAdminWeeklyDiscountsQuery = z.infer<
  typeof listAdminWeeklyDiscountsSchema
>;
