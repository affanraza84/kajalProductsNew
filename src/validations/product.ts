import { z } from "zod";

export const productCategorySchema = z.enum(["cake", "cookie"]);

export const productQuerySchema = z.object({
  category: productCategorySchema.optional(),
  featured: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "true")),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
});

export const createProductSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(5).max(2000),
  priceInPaise: z.number().int().min(100),
  category: productCategorySchema,
  ingredients: z.array(z.string().trim().min(1)).default([]),
  images: z.array(z.string().trim().min(1)).min(1),
  isFeatured: z.boolean().default(false),
  isAvailable: z.boolean().default(true),
  stock: z.number().int().min(0).default(50),
});

export const updateProductSchema = createProductSchema.partial();
