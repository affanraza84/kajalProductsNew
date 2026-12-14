import { z } from "zod";
import { ORDER_STATUSES } from "@/models/Order";

export const MAX_ORDER_ITEM_QUANTITY = 20;

export const orderItemInputSchema = z
  .object({
    productId: z.string().trim().min(1).optional(),
    legacyId: z.coerce.number().int().positive().optional(),
    quantity: z.coerce.number().int().min(1).max(MAX_ORDER_ITEM_QUANTITY),
  })
  .refine((data) => Boolean(data.productId || data.legacyId), {
    message: "Each order item must specify productId or legacyId",
  });

export const shippingAddressSchema = z.object({
  line1: z.string().trim().min(3).max(250),
  line2: z.string().trim().max(250).optional(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  postalCode: z.string().trim().min(4).max(12),
});

export const quoteOrderSchema = z.object({
  items: z.array(orderItemInputSchema).min(1).max(50),
  addressId: z.string().trim().min(1).optional(),
});

export const createOrderSchema = z.object({
  items: z.array(orderItemInputSchema).min(1).max(50),
  addressId: z.string().trim().min(1).optional(),
  shippingAddress: shippingAddressSchema.optional(),
  customerName: z.string().trim().min(2).max(120).optional(),
  customerEmail: z.string().trim().email().optional(),
  customerPhone: z.string().trim().min(7).max(20).optional(),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
  platform: z.enum(["web", "android"]).default("web"),
});

export const orderQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const updateOrderStatusSchema = z.object({
  orderStatus: z.enum(ORDER_STATUSES),
});
