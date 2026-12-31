import { z } from "zod";

const booleanQuery = z
  .enum(["true", "false"])
  .transform((value) => value === "true")
  .optional();

const imageSchema = z
  .string()
  .trim()
  .min(1)
  .max(1000)
  .refine(
    (value) => value.startsWith("/") || /^https?:\/\//i.test(value),
    "Image must be a valid URL or path",
  );

const hrefSchema = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine(
    (value) => value.startsWith("/") || /^https?:\/\//i.test(value),
    "Link must be a valid URL or path",
  );

const themeSchema = z.enum(["dark", "light", "blue", "pink", "green"]);

const bannerTypeSchema = z.enum(["HERO_SLIDE", "PROMO_CARD"]);

export const createBannerSchema = z.object({
  type: bannerTypeSchema,
  theme: themeSchema.default("light"),
  badge: z.string().trim().max(100).optional(),
  badgeBn: z.string().trim().max(100).optional(),
  title: z.string().trim().min(1).max(150),
  titleBn: z.string().trim().max(150).optional(),
  subtitle: z.string().trim().max(200).optional(),
  subtitleBn: z.string().trim().max(200).optional(),
  description: z.string().trim().max(300).optional(),
  descriptionBn: z.string().trim().max(300).optional(),
  image: imageSchema,
  images: z.array(imageSchema).max(10).optional(),
  href: hrefSchema.default("/shop"),
  ctaLabel: z.string().trim().min(1).max(50).default("Shop Now"),
  ctaLabelBn: z.string().trim().max(50).optional(),
  priceLabel: z.string().trim().max(50).optional(),
  price: z.number().positive().nullable().optional(),
  discountText: z.string().trim().max(50).optional(),
  discountTextBn: z.string().trim().max(50).optional(),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

export const updateBannerSchema = z.object({
  type: bannerTypeSchema.optional(),
  theme: themeSchema.optional(),
  badge: z.string().trim().max(100).nullable().optional(),
  badgeBn: z.string().trim().max(100).nullable().optional(),
  title: z.string().trim().min(1).max(150).optional(),
  titleBn: z.string().trim().max(150).nullable().optional(),
  subtitle: z.string().trim().max(200).nullable().optional(),
  subtitleBn: z.string().trim().max(200).nullable().optional(),
  description: z.string().trim().max(300).nullable().optional(),
  descriptionBn: z.string().trim().max(300).nullable().optional(),
  image: imageSchema.optional(),
  images: z.array(imageSchema).max(10).optional(),
  href: hrefSchema.optional(),
  ctaLabel: z.string().trim().min(1).max(50).optional(),
  ctaLabelBn: z.string().trim().max(50).nullable().optional(),
  priceLabel: z.string().trim().max(50).nullable().optional(),
  price: z.number().positive().nullable().optional(),
  discountText: z.string().trim().max(50).nullable().optional(),
  discountTextBn: z.string().trim().max(50).nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export const listAdminBannersSchema = z.object({
  type: bannerTypeSchema.optional(),
  isActive: booleanQuery,
});

export type ICreateBannerPayload = z.infer<typeof createBannerSchema>;
export type IUpdateBannerPayload = z.infer<typeof updateBannerSchema>;
export type IListAdminBannersQuery = z.infer<typeof listAdminBannersSchema>;
