import { cakes } from "@/data/cakes";
import { cookies } from "@/data/cookies";
import Product, { IProduct, ProductCategory } from "@/models/Product";

export interface SerializedProduct {
  id: string;
  legacyId?: number;
  slug: string;
  title: string;
  description: string;
  price: number;
  category: ProductCategory;
  ingredients: string;
  isFeatured: boolean;
  isAvailable: boolean;
  image: string;
  imagePath: string;
  stock: number;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function resolveImageUrl(imagePath: string, requestOrigin?: string): string {
  if (!imagePath) return "";
  if (imagePath.startsWith("http://") || imagePath.startsWith("https://")) {
    return imagePath;
  }
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL ||
    requestOrigin ||
    "http://localhost:3000"
  ).replace(/\/+$/, "");
  const normalizedPath = imagePath.startsWith("/") ? imagePath : `/${imagePath}`;
  return `${baseUrl}${normalizedPath}`;
}

export function serializeProduct(
  product: Pick<
    IProduct,
    | "_id"
    | "legacyId"
    | "slug"
    | "title"
    | "description"
    | "price"
    | "category"
    | "ingredients"
    | "isFeatured"
    | "isAvailable"
    | "image"
    | "stock"
  >,
  requestOrigin?: string
): SerializedProduct {
  return {
    id: String(product._id),
    legacyId: product.legacyId,
    slug: product.slug,
    title: product.title,
    description: product.description,
    price: product.price,
    category: product.category,
    ingredients: product.ingredients,
    isFeatured: product.isFeatured,
    isAvailable: product.isAvailable,
    image: resolveImageUrl(product.image, requestOrigin),
    imagePath: product.image,
    stock: product.stock,
  };
}

export function getStaticSeedProducts() {
  const cakeDocs = cakes.map((item) => ({
    legacyId: item.id,
    slug: slugify(item.title),
    title: item.title,
    description: item.description,
    price: item.price,
    category: "cake" as const,
    ingredients: item.ingredients,
    isFeatured: item.isFeatured,
    isAvailable: true,
    image: item.image,
    stock: 50,
  }));

  const cookieDocs = cookies.map((item) => ({
    legacyId: item.id,
    slug: slugify(item.title),
    title: item.title,
    description: item.description,
    price: item.price,
    category: "cookie" as const,
    ingredients: item.ingredients,
    isFeatured: item.isFeatured,
    isAvailable: true,
    image: item.image,
    stock: 50,
  }));

  return [...cakeDocs, ...cookieDocs];
}

export async function ensureProductsSeeded(): Promise<number> {
  const existingCount = await Product.countDocuments();
  if (existingCount > 0) {
    return existingCount;
  }

  const seedDocs = getStaticSeedProducts();
  await Product.insertMany(seedDocs, { ordered: false }).catch(() => undefined);
  return Product.countDocuments();
}
