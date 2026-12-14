import { z } from "zod";

export const createCustomOrderSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  customerPhone: z.string().trim().min(7).max(20),
  customerEmail: z.string().trim().email().max(200).optional(),
  occasion: z.string().trim().min(2).max(80),
  flavor: z.string().trim().min(2).max(80),
  weightKg: z.coerce.number().min(0.5).max(25),
  messageOnCake: z.string().trim().max(120).optional(),
  deliveryDate: z.string().trim().min(4).max(40),
  notes: z.string().trim().max(1000).optional(),
});
