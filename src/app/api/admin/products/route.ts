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
  serializeProduct,
  slugify,
} from "@/lib/productUtils";

export async function GET(request: NextRequest) {
  const authUser = await getAuthenticatedUser();
  if (!authUser) return unauthorizedResponse();
  if (!(await isUserAdmin(authUser.userId))) return forbiddenResponse();

  try {
    await dbConnect();
    await ensureProductsSeeded();
    const { origin } = new URL(request.url);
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
    const {
      title,
      description,
      price,
      category,
      ingredients = "",
      isFeatured = false,
      isAvailable = true,
      image,
      stock = 50,
    } = body;

    if (!title || !description || !price || !category || !image) {
      return NextResponse.json(
        { error: "title, description, price, category, and image are required" },
        { status: 400 }
      );
    }

    await dbConnect();

    const baseSlug = slugify(title);
    const existingSlug = await Product.findOne({ slug: baseSlug }).lean();
    const slug = existingSlug ? `${baseSlug}-${Date.now()}` : baseSlug;

    const created = await Product.create({
      slug,
      title,
      description,
      price: Number(price),
      category,
      ingredients,
      isFeatured: Boolean(isFeatured),
      isAvailable: Boolean(isAvailable),
      image,
      stock: Number(stock),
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
