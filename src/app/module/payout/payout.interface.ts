import { z } from "zod";

export const createPayoutSchema = z.object({
  sellerId: z.string().trim().min(1),
  method: z
    .enum(["BKASH", "NAGAD", "BANK", "CASH", "MANUAL"])
    .default("MANUAL"),
  reference: z.string().trim().max(120).optional(),
  note: z.string().trim().max(500).optional(),
});

export type ICreatePayoutPayload = z.infer<typeof createPayoutSchema>;
