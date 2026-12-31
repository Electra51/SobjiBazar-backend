import { z } from "zod";

const booleanQuery = z
  .enum(["true", "false"])
  .transform((value) => value === "true")
  .optional();

export const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  nameBn: z.string().trim().max(100).optional(),
  description: z.string().trim().max(2000).optional(),
  descriptionBn: z.string().trim().max(2000).optional(),
  image: z.url().max(1000).optional(),
  icon: z.string().trim().max(255).optional(),
  parentId: z.string().trim().min(1).optional(),
  sortOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export const updateCategorySchema = createCategorySchema.partial().extend({
  image: z.url().max(1000).nullable().optional(),
});

export const listCategoriesSchema = z.object({
  tree: booleanQuery,
  includeInactive: booleanQuery,
});

export const topCategoriesSchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).default(6),
});

export type ICreateCategoryPayload = z.infer<typeof createCategorySchema>;
export type IUpdateCategoryPayload = z.infer<typeof updateCategorySchema>;
export type IListCategoriesQuery = z.infer<typeof listCategoriesSchema>;
export type ITopCategoriesQuery = z.infer<typeof topCategoriesSchema>;
