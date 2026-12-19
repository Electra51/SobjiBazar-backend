import { z } from "zod";

const productUnitSchema = z.enum([
  "KG",
  "GRAM",
  "PIECE",
  "PACK",
  "LITRE",
  "ML",
]);

export const productVariantSchema = z.object({
  id: z.string().trim().min(1).optional(),
  label: z.string().trim().max(100).optional(),
  unit: productUnitSchema,
  price: z.number().positive(),
  mrp: z.number().positive().optional(),
  stock: z.number().int().min(0).default(0),
  sku: z.string().trim().max(100).optional(),
  isDefault: z.boolean().optional(),
});

export const createProductSchema = z.object({
  name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(5000).optional(),
  categoryId: z.string().trim().min(1),
  images: z.array(z.url().max(1000)).max(10).optional(),
  variants: z.array(productVariantSchema).min(1).max(20),
});

export const updateProductSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim().max(5000).optional(),
  categoryId: z.string().trim().min(1).optional(),
  images: z.array(z.url().max(1000)).max(10).optional(),
  variants: z.array(productVariantSchema).min(1).max(20).optional(),
  isActive: z.boolean().optional(),
});

export const updateProductStockSchema = z.object({
  variants: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        stock: z.number().int().min(0),
      }),
    )
    .min(1),
});

export const listProductsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(12),
    categoryId: z.string().trim().optional(),
    sellerId: z.string().trim().optional(),
    search: z.string().trim().optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    sort: z.enum(["newest", "name"]).default("newest"),
  })
  .refine(
    (data) =>
      data.minPrice === undefined ||
      data.maxPrice === undefined ||
      data.minPrice <= data.maxPrice,
    {
      message: "minPrice cannot be greater than maxPrice",
      path: ["minPrice"],
    },
  );

export const listMyProductsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
  search: z.string().trim().optional(),
});

export const listAdminProductsSchema = listMyProductsSchema.extend({
  sellerId: z.string().trim().optional(),
  categoryId: z.string().trim().optional(),
});

export const rejectProductSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
});

export type IProductVariantPayload = z.infer<typeof productVariantSchema>;
export type ICreateProductPayload = z.infer<typeof createProductSchema>;
export type IUpdateProductPayload = z.infer<typeof updateProductSchema>;
export type IUpdateProductStockPayload = z.infer<
  typeof updateProductStockSchema
>;
export type IListProductsQuery = z.infer<typeof listProductsSchema>;
export type IListMyProductsQuery = z.infer<typeof listMyProductsSchema>;
export type IListAdminProductsQuery = z.infer<typeof listAdminProductsSchema>;
export type IRejectProductPayload = z.infer<typeof rejectProductSchema>;
