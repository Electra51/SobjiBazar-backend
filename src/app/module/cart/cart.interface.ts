import { z } from "zod";

export const addCartItemSchema = z.object({
  variantId: z.string().trim().min(1),
  quantity: z.number().int().min(1).max(99).default(1),
});

export const updateCartItemSchema = z.object({
  quantity: z.number().int().min(1).max(99),
});

export type IAddCartItemPayload = z.infer<typeof addCartItemSchema>;
export type IUpdateCartItemPayload = z.infer<typeof updateCartItemSchema>;
