import { z } from "zod";

const CUSTOM_ORDER_STATUS_VALUES = [
  "SUBMITTED",
  "REVIEWED",
  "QUOTED",
  "CONFIRMED",
  "CANCELLED",
] as const;

export const createCustomOrderSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  customerPhone: z.string().trim().min(7).max(20),
  customerEmail: z.string().trim().email().max(200).optional(),
  cakeType: z.string().trim().min(2).max(80).default("Eggless Custom Cake"),
  occasion: z.string().trim().min(2).max(80),
  requestedSize: z.string().trim().min(1).max(40).default("1 kg"),
  flavor: z.string().trim().min(2).max(80),
  designDescription: z.string().trim().max(1500).optional(),
  referenceImageUrls: z.array(z.string().trim().url()).max(5).default([]),
  messageOnCake: z.string().trim().max(120).optional(),
  deliveryDate: z.string().trim().min(4).max(40),
  notes: z.string().trim().max(1500).optional(),
});

export const updateCustomOrderAdminSchema = z.object({
  status: z.enum(CUSTOM_ORDER_STATUS_VALUES).optional(),
  adminNotes: z.string().trim().max(1500).optional(),
});
