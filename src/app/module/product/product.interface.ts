import { z } from "zod";

const productUnitSchema = z.enum([
  "KG",
  "GRAM",
  "PIECE",
  "PACK",
  "LITRE",
  "ML",
]);

export const productVariantSchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    label: z.string().trim().max(100).optional(),
    unit: productUnitSchema,
    price: z.number().positive(),
    mrp: z.number().positive().optional(),
    stock: z.number().int().min(0).default(0),
    sku: z.string().trim().max(100).optional(),
    isDefault: z.boolean().optional(),
  })
  .superRefine((variant, ctx) => {
    if (variant.mrp !== undefined && variant.mrp < variant.price) {
      ctx.addIssue({
        code: "custom",
        message: "MRP cannot be less than the selling price",
        path: ["mrp"],
      });
    }
  });

const validateExpiryDate = (
  data: { expiryDate?: Date | null },
  ctx: z.RefinementCtx,
) => {
  if (!data.expiryDate) return;

  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  if (data.expiryDate.getTime() < todayStart.getTime()) {
    ctx.addIssue({
      code: "custom",
      message: "Expiry date cannot be in the past",
      path: ["expiryDate"],
    });
  }
};

export const createProductSchema = z.object({
  name: z.string().trim().min(2).max(150),
  nameBn: z.string().trim().max(150).optional(),
  description: z.string().trim().max(5000).optional(),
  descriptionBn: z.string().trim().max(5000).optional(),
  specifications: z.string().trim().max(5000).optional(),
  benefits: z.string().trim().max(5000).optional(),
  instructions: z.string().trim().max(5000).optional(),
  details: z.string().trim().max(5000).optional(),
  brand: z.string().trim().max(100).nullable().optional(),
  lowStockThreshold: z.coerce.number().int().min(0).max(9999).optional(),
  storageType: z.enum(["AMBIENT", "CHILLED", "FROZEN"]).nullable().optional(),
  storageTemperature: z.string().trim().max(100).nullable().optional(),
  expiryDate: z.coerce.date().nullable().optional(),
  cutType: z.string().trim().max(100).nullable().optional(),
  sourceFarm: z.string().trim().max(150).nullable().optional(),
  packingDate: z.coerce.date().nullable().optional(),
  shelfLife: z.string().trim().max(100).nullable().optional(),
  dietaryType: z.enum(["VEG", "NON_VEG", "EGG"]).nullable().optional(),
  isHalal: z.boolean().optional(),
  ingredients: z.string().trim().max(3000).nullable().optional(),
  allergenInfo: z.string().trim().max(1000).nullable().optional(),
  nutritionInfo: z.string().trim().max(3000).nullable().optional(),
  volume: z.string().trim().max(100).nullable().optional(),
  sugarContent: z.string().trim().max(100).nullable().optional(),
  fragrance: z.string().trim().max(150).nullable().optional(),
  safetyWarning: z.string().trim().max(1000).nullable().optional(),
  returnPolicy: z.string().trim().max(1000).nullable().optional(),
  categoryId: z.string().trim().min(1),
  images: z.array(z.url().max(1000)).max(10).optional(),
  variants: z.array(productVariantSchema).min(1).max(1),
}).superRefine(validateExpiryDate);

export const updateProductSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  nameBn: z.string().trim().max(150).nullable().optional(),
  description: z.string().trim().max(5000).optional(),
  descriptionBn: z.string().trim().max(5000).nullable().optional(),
  specifications: z.string().trim().max(5000).optional(),
  benefits: z.string().trim().max(5000).optional(),
  instructions: z.string().trim().max(5000).optional(),
  details: z.string().trim().max(5000).optional(),
  brand: z.string().trim().max(100).nullable().optional(),
  lowStockThreshold: z.coerce.number().int().min(0).max(9999).optional(),
  storageType: z.enum(["AMBIENT", "CHILLED", "FROZEN"]).nullable().optional(),
  storageTemperature: z.string().trim().max(100).nullable().optional(),
  expiryDate: z.coerce.date().nullable().optional(),
  cutType: z.string().trim().max(100).nullable().optional(),
  sourceFarm: z.string().trim().max(150).nullable().optional(),
  packingDate: z.coerce.date().nullable().optional(),
  shelfLife: z.string().trim().max(100).nullable().optional(),
  dietaryType: z.enum(["VEG", "NON_VEG", "EGG"]).nullable().optional(),
  isHalal: z.boolean().optional(),
  ingredients: z.string().trim().max(3000).nullable().optional(),
  allergenInfo: z.string().trim().max(1000).nullable().optional(),
  nutritionInfo: z.string().trim().max(3000).nullable().optional(),
  volume: z.string().trim().max(100).nullable().optional(),
  sugarContent: z.string().trim().max(100).nullable().optional(),
  fragrance: z.string().trim().max(150).nullable().optional(),
  safetyWarning: z.string().trim().max(1000).nullable().optional(),
  returnPolicy: z.string().trim().max(1000).nullable().optional(),
  categoryId: z.string().trim().min(1).optional(),
  images: z.array(z.url().max(1000)).max(10).optional(),
  variants: z.array(productVariantSchema).min(1).max(1).optional(),
  isActive: z.boolean().optional(),
}).superRefine(validateExpiryDate);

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

const booleanQuery = z
  .enum(["true", "false"])
  .transform((value) => value === "true")
  .optional();

export const listProductsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(12),
    categoryId: z.string().trim().optional(),
    categoryIds: z.string().trim().optional(),
    sellerId: z.string().trim().optional(),
    search: z.string().trim().optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    inStock: booleanQuery,
    onSale: booleanQuery,
    featured: booleanQuery,
    sort: z
      .enum(["newest", "name", "price_asc", "price_desc"])
      .default("newest"),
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
  hidden: booleanQuery,
});

export const setProductFeaturedSchema = z.object({
  isFeatured: z.boolean(),
});

export const setProductVisibilitySchema = z.object({
  hidden: z.boolean(),
});

export const topProductsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(12).default(5),
});

export const trackProductEventSchema = z.object({
  type: z.enum(["VIEW", "WISHLIST_ADD"]),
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
export type ISetProductFeaturedPayload = z.infer<
  typeof setProductFeaturedSchema
>;
export type ITopProductsQuery = z.infer<typeof topProductsQuerySchema>;
export type ITrackProductEventPayload = z.infer<
  typeof trackProductEventSchema
>;
export type ISetProductVisibilityPayload = z.infer<
  typeof setProductVisibilitySchema
>;
