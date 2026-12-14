import { z } from "zod";

const booleanQuery = z
  .enum(["true", "false"])
  .transform((value) => value === "true")
  .optional();

export const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(2000).optional(),
  image: z.url().max(1000).optional(),
  icon: z.string().trim().max(255).optional(),
  parentId: z.string().trim().min(1).optional(),
  sortOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export const updateCategorySchema = createCategorySchema.partial();

export const listCategoriesSchema = z.object({
  tree: booleanQuery,
  includeInactive: booleanQuery,
});

export type ICreateCategoryPayload = z.infer<typeof createCategorySchema>;
export type IUpdateCategoryPayload = z.infer<typeof updateCategorySchema>;
export type IListCategoriesQuery = z.infer<typeof listCategoriesSchema>;
