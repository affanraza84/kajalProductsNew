import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import Product, { type IProduct, type ProductCategory } from "@/models/Product";
import { cakes } from "@/data/cakes";
import { cookies } from "@/data/cookies";

export interface SerializedProduct {
  id: string;
  legacyId?: number;
  name: string;
  slug: string;
  description: string;
  priceInPaise: number;
  priceInRupees: number;
  category: ProductCategory;
  ingredients: string[];
  images: string[];
  imagePaths: string[];
  isFeatured: boolean;
  isAvailable: boolean;
  stock: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductQueryOptions {
  category?: ProductCategory;
  featured?: boolean;
  search?: string;
  page?: number;
  limit?: number;
  origin?: string;
}

export interface PaginatedProductsResult {
  products: SerializedProduct[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
  source: "mongodb" | "static-fallback";
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function normalizeImagePath(imagePath: string): string {
  if (!imagePath) return "";
  // Normalize transient Vercel preview or localhost URLs back to relative /images/... paths
  if (imagePath.startsWith("http://") || imagePath.startsWith("https://")) {
    try {
      const parsed = new URL(imagePath);
      if (
        parsed.pathname.startsWith("/images/") &&
        (parsed.hostname.endsWith(".vercel.app") ||
          parsed.hostname === "localhost" ||
          parsed.hostname === "127.0.0.1")
      ) {
        return parsed.pathname;
      }
      return imagePath;
    } catch {
      return imagePath;
    }
  }
  return imagePath.startsWith("/") ? imagePath : `/${imagePath}`;
}

export function resolveImageUrl(imagePath: string, requestOrigin?: string): string {
  const normalized = normalizeImagePath(imagePath);
  if (!normalized) return "";
  if (normalized.startsWith("http://") || normalized.startsWith("https://")) {
    return normalized;
  }
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL ||
    requestOrigin ||
    "http://localhost:3000"
  ).replace(/\/+$/, "");
  return `${baseUrl}${normalized}`;
}

export function parseIngredients(input: string | string[]): string[] {
  if (Array.isArray(input)) {
    return input.map((s) => s.trim()).filter(Boolean);
  }
  return input
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function serializeProduct(
  product: Pick<
    IProduct,
    | "_id"
    | "legacyId"
    | "name"
    | "slug"
    | "description"
    | "priceInPaise"
    | "category"
    | "ingredients"
    | "images"
    | "isFeatured"
    | "isAvailable"
    | "stock"
  > & { createdAt?: Date; updatedAt?: Date },
  requestOrigin?: string
): SerializedProduct {
  const rawImages = Array.isArray(product.images) ? product.images : [];
  const normalizedPaths = rawImages.map((img) => normalizeImagePath(img));
  return {
    id: String(product._id),
    legacyId: product.legacyId,
    name: product.name,
    slug: product.slug,
    description: product.description,
    priceInPaise: product.priceInPaise,
    priceInRupees: Math.round(product.priceInPaise / 100),
    category: product.category,
    ingredients: Array.isArray(product.ingredients) ? product.ingredients : [],
    images: normalizedPaths.map((img) => resolveImageUrl(img, requestOrigin)),
    imagePaths: normalizedPaths,
    isFeatured: product.isFeatured,
    isAvailable: product.isAvailable,
    stock: product.stock,
    createdAt: product.createdAt?.toISOString?.(),
    updatedAt: product.updatedAt?.toISOString?.(),
  };
}

export function getStaticSeedProducts(origin?: string) {
  const mapItem = (
    item: {
      id: number;
      title: string;
      description: string;
      price: number;
      ingredients: string;
      isFeatured: boolean;
      image: string;
    },
    category: ProductCategory
  ) => {
    if (!Number.isFinite(item.price) || item.price <= 0) {
      throw new Error(`Invalid price for product ${item.title} (id: ${item.id}): ${item.price}`);
    }
    const priceInPaise = Math.round(item.price * 100);
    return {
      legacyId: item.id,
      name: item.title.trim(),
      slug: slugify(item.title),
      description: item.description.trim(),
      priceInPaise,
      category,
      ingredients: parseIngredients(item.ingredients),
      images: [normalizeImagePath(item.image)],
      isFeatured: Boolean(item.isFeatured),
      isAvailable: true,
      stock: 50,
    };
  };

  return [
    ...cakes.map((c) => mapItem(c, "cake")),
    ...cookies.map((c) => mapItem(c, "cookie")),
  ];
}

export async function ensureProductsSeeded(origin?: string): Promise<number> {
  const existingCount = await Product.countDocuments();
  if (existingCount > 0) {
    return existingCount;
  }

  const seedDocs = getStaticSeedProducts(origin);
  for (const doc of seedDocs) {
    await Product.updateOne(
      { legacyId: doc.legacyId },
      { $setOnInsert: doc },
      { upsert: true }
    );
  }
  return Product.countDocuments();
}

export async function getActiveProducts(
  options: ProductQueryOptions = {}
): Promise<PaginatedProductsResult> {
  const page = Math.max(1, Math.floor(options.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(options.limit ?? 24)));
  const search = options.search?.trim();

  if (!process.env.MONGODB_URI) {
    let items = getStaticSeedProducts(options.origin).map((doc) => ({
      id: String(doc.legacyId),
      legacyId: doc.legacyId,
      name: doc.name,
      slug: doc.slug,
      description: doc.description,
      priceInPaise: doc.priceInPaise,
      priceInRupees: Math.round(doc.priceInPaise / 100),
      category: doc.category,
      ingredients: doc.ingredients,
      images: doc.images.map((img) => resolveImageUrl(img, options.origin)),
      imagePaths: doc.images,
      isFeatured: doc.isFeatured,
      isAvailable: doc.isAvailable,
      stock: doc.stock,
    }));

    if (options.category) {
      items = items.filter((p) => p.category === options.category);
    }
    if (options.featured) {
      items = items.filter((p) => p.isFeatured);
    }
    if (search) {
      const q = search.toLowerCase();
      items = items.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      );
    }

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const start = (page - 1) * limit;

    return {
      products: items.slice(start, start + limit),
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
      source: "static-fallback",
    };
  }

  await dbConnect();
  await ensureProductsSeeded(options.origin);

  const filter: Record<string, unknown> = { isAvailable: true };
  if (options.category) {
    filter.category = options.category;
  }
  if (options.featured) {
    filter.isFeatured = true;
  }
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } },
    ];
  }

  const [total, docs] = await Promise.all([
    Product.countDocuments(filter),
    Product.find(filter)
      .sort({ legacyId: 1, createdAt: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    products: docs.map((doc) => serializeProduct(doc, options.origin)),
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
    source: "mongodb",
  };
}

export async function getProductById(
  id: string,
  origin?: string
): Promise<SerializedProduct | null> {
  if (!process.env.MONGODB_URI) {
    const numericId = Number(id);
    const match = getStaticSeedProducts(origin).find(
      (p) => p.slug === id || (!Number.isNaN(numericId) && p.legacyId === numericId)
    );
    if (!match) return null;
    return {
      ...match,
      id: String(match.legacyId),
      priceInRupees: Math.round(match.priceInPaise / 100),
      images: match.images.map((img) => resolveImageUrl(img, origin)),
      imagePaths: match.images,
    };
  }

  await dbConnect();
  await ensureProductsSeeded(origin);

  let doc = null;
  if (mongoose.Types.ObjectId.isValid(id)) {
    doc = await Product.findById(id).lean();
  } else if (/^\d+$/.test(id)) {
    doc = await Product.findOne({ legacyId: Number(id) }).lean();
  } else {
    doc = await Product.findOne({ slug: id.toLowerCase() }).lean();
  }

  return doc ? serializeProduct(doc, origin) : null;
}

export async function getProductBySlug(
  slug: string,
  origin?: string
): Promise<SerializedProduct | null> {
  if (!process.env.MONGODB_URI) {
    const match = getStaticSeedProducts(origin).find((p) => p.slug === slug);
    if (!match) return null;
    return {
      ...match,
      id: String(match.legacyId),
      priceInRupees: Math.round(match.priceInPaise / 100),
      images: match.images.map((img) => resolveImageUrl(img, origin)),
      imagePaths: match.images,
    };
  }

  await dbConnect();
  await ensureProductsSeeded(origin);

  const doc = await Product.findOne({ slug: slug.toLowerCase() }).lean();
  return doc ? serializeProduct(doc, origin) : null;
}

export async function getFeaturedProducts(
  category?: ProductCategory,
  origin?: string
): Promise<SerializedProduct[]> {
  const result = await getActiveProducts({
    category,
    featured: true,
    limit: 50,
    origin,
  });
  return result.products;
}

export async function isProductAvailable(id: string): Promise<boolean> {
  const product = await getProductById(id);
  return Boolean(product && product.isAvailable && product.stock > 0);
}

export async function getCategories() {
  if (!process.env.MONGODB_URI) {
    const items = getStaticSeedProducts();
    const cakeCount = items.filter((p) => p.category === "cake").length;
    const cookieCount = items.filter((p) => p.category === "cookie").length;
    return [
      { slug: "cake", name: "Cakes", count: cakeCount },
      { slug: "cookie", name: "Cookies", count: cookieCount },
    ];
  }

  await dbConnect();
  await ensureProductsSeeded();

  const grouped = await Product.aggregate<{ _id: ProductCategory; count: number }>([
    { $match: { isAvailable: true } },
    { $group: { _id: "$category", count: { $sum: 1 } } },
  ]);

  const countMap = new Map(grouped.map((g) => [g._id, g.count]));
  return [
    { slug: "cake", name: "Cakes", count: countMap.get("cake") ?? 0 },
    { slug: "cookie", name: "Cookies", count: countMap.get("cookie") ?? 0 },
  ];
}
