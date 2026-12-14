import { z } from "zod";

export const cartItemSchema = z.object({
  productId: z.string().trim().min(1).optional(),
  legacyId: z.coerce.number().int().positive().optional(),
  quantity: z.coerce.number().int().min(1).max(50).default(1),
}).refine((data) => Boolean(data.productId || data.legacyId), {
  message: "Either productId or legacyId is required",
});

export const updateCartItemSchema = z.object({
  productId: z.string().trim().min(1).optional(),
  legacyId: z.coerce.number().int().positive().optional(),
  quantity: z.coerce.number().int().min(0).max(50),
}).refine((data) => Boolean(data.productId || data.legacyId), {
  message: "Either productId or legacyId is required",
});

export const syncCartSchema = z.object({
  items: z.array(cartItemSchema).max(100),
});
