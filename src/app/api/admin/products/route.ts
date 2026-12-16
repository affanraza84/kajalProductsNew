import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import { requireAdmin } from "@/lib/auth";
import { handleRouteError } from "@/utils/apiResponse";
import Product from "@/models/Product";
import { createProductSchema } from "@/validations/product";
import {
  ensureProductsSeeded,
  parseIngredients,
  serializeProduct,
  slugify,
} from "@/lib/productService";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);
    const { origin } = new URL(request.url);
    await dbConnect();
    await ensureProductsSeeded(origin);
    const products = await Product.find().sort({ legacyId: 1, createdAt: -1 }).lean();

    return NextResponse.json({
      products: products.map((p) => serializeProduct(p, origin)),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireAdmin(request);
    const body = await request.json();

    const normalized = {
      name: body.name ?? body.title,
      description: body.description,
      category: body.category,
      priceInPaise:
        body.priceInPaise !== undefined
          ? Math.round(Number(body.priceInPaise))
          : body.price !== undefined
            ? Math.round(Number(body.price) * 100)
            : undefined,
      images: Array.isArray(body.images)
        ? body.images
        : body.image
          ? [body.image]
          : [],
      ingredients: parseIngredients(body.ingredients ?? []),
      isFeatured: body.isFeatured !== undefined ? Boolean(body.isFeatured) : false,
      isAvailable: body.isAvailable !== undefined ? Boolean(body.isAvailable) : true,
      stock: body.stock !== undefined ? Math.floor(Number(body.stock)) : 50,
    };

    const parsed = createProductSchema.parse(normalized);

    await dbConnect();

    const baseSlug = slugify(parsed.name);
    const existingSlug = await Product.findOne({ slug: baseSlug }).lean();
    const slug = existingSlug ? `${baseSlug}-${Date.now()}` : baseSlug;

    const created = await Product.create({
      slug,
      name: parsed.name,
      description: parsed.description,
      priceInPaise: parsed.priceInPaise,
      category: parsed.category,
      ingredients: parsed.ingredients,
      isFeatured: parsed.isFeatured,
      isAvailable: parsed.isAvailable,
      images: parsed.images,
      stock: parsed.stock,
    });

    const { origin } = new URL(request.url);
    return NextResponse.json(
      { product: serializeProduct(created, origin) },
      { status: 201 }
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
