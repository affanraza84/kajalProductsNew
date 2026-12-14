import { z } from "zod";

export const createAddressSchema = z.object({
  label: z.string().trim().min(1).max(40).default("Home"),
  recipientName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(20),
  line1: z.string().trim().min(3).max(250),
  line2: z.string().trim().max(250).optional(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  postalCode: z.string().trim().min(4).max(12),
  isDefault: z.boolean().default(false),
});

export const updateAddressSchema = createAddressSchema.partial();
