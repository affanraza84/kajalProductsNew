import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import {
  forbiddenResponse,
  getAuthenticatedUser,
  isUserAdmin,
  unauthorizedResponse,
} from "@/lib/auth";
import Product from "@/models/Product";
import {
  ensureProductsSeeded,
  parseIngredients,
  serializeProduct,
  slugify,
} from "@/lib/productService";

export async function GET(request: NextRequest) {
  const authUser = await getAuthenticatedUser();
  if (!authUser) return unauthorizedResponse();
  if (!(await isUserAdmin(authUser.userId))) return forbiddenResponse();

  try {
    const { origin } = new URL(request.url);
    await dbConnect();
    await ensureProductsSeeded(origin);
    const products = await Product.find().sort({ legacyId: 1, createdAt: -1 }).lean();

    return NextResponse.json({
      products: products.map((p) => serializeProduct(p, origin)),
    });
  } catch (error) {
    console.error("GET /api/admin/products error:", error);
    return NextResponse.json(
      { error: "Failed to fetch products" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const authUser = await getAuthenticatedUser();
  if (!authUser) return unauthorizedResponse();
  if (!(await isUserAdmin(authUser.userId))) return forbiddenResponse();

  try {
    const body = await request.json();
    const name = body.name ?? body.title;
    const description = body.description;
    const category = body.category;
    const priceInPaise =
      body.priceInPaise !== undefined
        ? Math.round(Number(body.priceInPaise))
        : Math.round(Number(body.price) * 100);
    const images: string[] = Array.isArray(body.images)
      ? body.images
      : body.image
        ? [body.image]
        : [];
    const ingredients = parseIngredients(body.ingredients ?? []);
    const isFeatured = Boolean(body.isFeatured ?? false);
    const isAvailable = Boolean(body.isAvailable ?? true);
    const stock = Math.max(0, Math.floor(Number(body.stock ?? 50)));

    if (!name || !description || !priceInPaise || !category || images.length === 0) {
      return NextResponse.json(
        { error: "name, description, price, category, and image are required" },
        { status: 400 }
      );
    }

    await dbConnect();

    const baseSlug = slugify(name);
    const existingSlug = await Product.findOne({ slug: baseSlug }).lean();
    const slug = existingSlug ? `${baseSlug}-${Date.now()}` : baseSlug;

    const created = await Product.create({
      slug,
      name,
      description,
      priceInPaise,
      category,
      ingredients,
      isFeatured,
      isAvailable,
      images,
      stock,
    });

    const { origin } = new URL(request.url);
    return NextResponse.json(
      { product: serializeProduct(created, origin) },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/admin/products error:", error);
    return NextResponse.json(
      { error: "Failed to create product" },
      { status: 500 }
    );
  }
}
