import { z } from "zod";

const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be in HH:mm format");

const booleanQuery = z
  .enum(["true", "false"])
  .transform((value) => value === "true")
  .optional();

export const createDeliverySlotSchema = z
  .object({
    label: z.string().trim().min(2).max(100),
    startTime: timeSchema,
    endTime: timeSchema,
    capacity: z.number().int().min(1).max(10000).optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).optional(),
  })
  .refine((data) => data.startTime < data.endTime, {
    message: "startTime must be before endTime",
    path: ["endTime"],
  });

export const updateDeliverySlotSchema = z.object({
  label: z.string().trim().min(2).max(100).optional(),
  startTime: timeSchema.optional(),
  endTime: timeSchema.optional(),
  capacity: z.number().int().min(1).max(10000).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export const listDeliverySlotsSchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
    .optional(),
  includeInactive: booleanQuery,
});

export type ICreateDeliverySlotPayload = z.infer<
  typeof createDeliverySlotSchema
>;
export type IUpdateDeliverySlotPayload = z.infer<
  typeof updateDeliverySlotSchema
>;
export type IListDeliverySlotsQuery = z.infer<
  typeof listDeliverySlotsSchema
>;
