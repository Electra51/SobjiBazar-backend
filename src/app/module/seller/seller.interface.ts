import { z } from "zod";
import { Gender } from "../../../generated/prisma/enums.js";

export const applySellerSchema = z.object({
  storeName: z.string().trim().min(2).max(100),
  description: z.string().trim().max(2000).optional(),
  logo: z.url().max(1000).optional(),
  contactNumber: z.string().trim().min(6).max(20),
  address: z.string().trim().min(5).max(500),
  registrationNumber: z.string().trim().max(100).optional(),
  nidNumber: z.string().trim().max(50).optional(),
});

export const applySellerAsGuestSchema = applySellerSchema.extend({
  name: z.string().trim().min(2).max(100),
  email: z.email(),
  password: z.string().min(8).max(128),
});

export const listSellerApplicationsSchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export const rejectSellerApplicationSchema = z.object({
  adminNote: z.string().trim().max(1000).optional(),
});

export const updateSellerProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(2000).optional(),
  contactNumber: z.string().trim().min(6).max(20).optional(),
  address: z.string().trim().min(5).max(500).optional(),
  logo: z.url().optional(),
  banner: z.url().optional(),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]).optional(),
  vacationMode: z.boolean().optional(),
  minOrderAmount: z.number().min(0).optional(),
});

export type IApplySellerPayload = z.infer<typeof applySellerSchema>;
export type IApplySellerAsGuestPayload = z.infer<
  typeof applySellerAsGuestSchema
>;
export type IListSellerApplicationsQuery = z.infer<
  typeof listSellerApplicationsSchema
>;
export type IUpdateSellerProfilePayload = z.infer<
  typeof updateSellerProfileSchema
>;

export interface IUpdateSellerPayload {
  seller?: {
    name?: string;
    profilePhoto?: string;
    contactNumber?: string;
    address?: string;
    gender?: Gender;
    commissionRate?: number;
    isActive?: boolean;
    vacationMode?: boolean;
    minOrderAmount?: number;
  };
}
