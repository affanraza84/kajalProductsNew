import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import Product from "@/models/Product";
import {
  ensureProductsSeeded,
  getStaticSeedProducts,
  resolveImageUrl,
  serializeProduct,
} from "@/lib/productUtils";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { origin } = new URL(request.url);

  try {
    if (!process.env.MONGODB_URI) {
      const numericId = Number(id);
      const match = getStaticSeedProducts().find(
        (p) => p.slug === id || (!Number.isNaN(numericId) && p.legacyId === numericId)
      );
      if (!match) {
        return NextResponse.json({ error: "Product not found" }, { status: 404 });
      }
      return NextResponse.json({
        product: {
          ...match,
          id: String(match.legacyId),
          image: resolveImageUrl(match.image, origin),
          imagePath: match.image,
        },
        source: "static-fallback",
      });
    }

    await dbConnect();
    await ensureProductsSeeded();

    let doc = null;
    if (mongoose.Types.ObjectId.isValid(id)) {
      doc = await Product.findById(id).lean();
    }
    if (!doc && /^\d+$/.test(id)) {
      doc = await Product.findOne({ legacyId: Number(id) }).lean();
    }
    if (!doc) {
      doc = await Product.findOne({ slug: id }).lean();
    }

    if (!doc) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    return NextResponse.json({
      product: serializeProduct(doc, origin),
      source: "mongodb",
    });
  } catch (error) {
    console.error("GET /api/products/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to fetch product" },
      { status: 500 }
    );
  }
}
