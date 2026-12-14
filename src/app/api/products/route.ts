import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import Product from "@/models/Product";
import {
  ensureProductsSeeded,
  getStaticSeedProducts,
  resolveImageUrl,
  serializeProduct,
} from "@/lib/productUtils";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const category = searchParams.get("category");
  const featured = searchParams.get("featured");
  const search = searchParams.get("search")?.trim();

  try {
    if (!process.env.MONGODB_URI) {
      let fallback = getStaticSeedProducts().map((item) => ({
        id: String(item.legacyId),
        legacyId: item.legacyId,
        slug: item.slug,
        title: item.title,
        description: item.description,
        price: item.price,
        category: item.category,
        ingredients: item.ingredients,
        isFeatured: item.isFeatured,
        isAvailable: item.isAvailable,
        image: resolveImageUrl(item.image, origin),
        imagePath: item.image,
        stock: item.stock,
      }));

      if (category === "cake" || category === "cookie") {
        fallback = fallback.filter((p) => p.category === category);
      }
      if (featured === "true") {
        fallback = fallback.filter((p) => p.isFeatured);
      }
      if (search) {
        const q = search.toLowerCase();
        fallback = fallback.filter(
          (p) =>
            p.title.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q)
        );
      }

      return NextResponse.json({
        products: fallback,
        source: "static-fallback",
      });
    }

    await dbConnect();
    await ensureProductsSeeded();

    const query: Record<string, unknown> = { isAvailable: true };
    if (category === "cake" || category === "cookie") {
      query.category = category;
    }
    if (featured === "true") {
      query.isFeatured = true;
    }
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } },
      ];
    }

    const docs = await Product.find(query).sort({ legacyId: 1, createdAt: 1 }).lean();

    return NextResponse.json({
      products: docs.map((doc) => serializeProduct(doc, origin)),
      source: "mongodb",
    });
  } catch (error) {
    console.error("GET /api/products error:", error);
    return NextResponse.json(
      { error: "Failed to fetch products" },
      { status: 500 }
    );
  }
}
