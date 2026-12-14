import { z } from "zod";

export const createReviewSchema = z.object({
  orderItemId: z.string().trim().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional(),
});

export const updateReviewSchema = z.object({
  rating: z.number().int().min(1).max(5).optional(),
  comment: z.string().trim().max(2000).optional(),
});

export const replyReviewSchema = z.object({
  reply: z.string().trim().min(1).max(2000),
});

export const setReviewVisibilitySchema = z.object({
  isVisible: z.boolean(),
});

export const listReviewsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export const listAdminReviewsSchema = listReviewsSchema.extend({
  isVisible: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  productId: z.string().trim().optional(),
});

export type ICreateReviewPayload = z.infer<typeof createReviewSchema>;
export type IUpdateReviewPayload = z.infer<typeof updateReviewSchema>;
export type IReplyReviewPayload = z.infer<typeof replyReviewSchema>;
export type ISetReviewVisibilityPayload = z.infer<
  typeof setReviewVisibilitySchema
>;
export type IListReviewsQuery = z.infer<typeof listReviewsSchema>;
export type IListAdminReviewsQuery = z.infer<
  typeof listAdminReviewsSchema
>;
