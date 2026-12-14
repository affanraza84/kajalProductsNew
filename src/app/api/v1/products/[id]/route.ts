import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getProductById } from "@/lib/productService";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { origin } = new URL(request.url);

    if (!id || id.trim().length === 0) {
      return NextResponse.json(
        { error: "Product identifier is required." },
        { status: 400 }
      );
    }

    // Reject malformed hex strings that look like broken ObjectIds (24 chars but invalid hex)
    if (id.length === 24 && /^[0-9a-fA-F]+$/.test(id) === false && !id.includes("-")) {
      return NextResponse.json(
        { error: "Invalid product identifier format." },
        { status: 400 }
      );
    }

    const looksLikeObjectId = /^[0-9a-fA-F]{24}$/.test(id);
    if (looksLikeObjectId && !mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "Invalid product ObjectId." },
        { status: 400 }
      );
    }

    const product = await getProductById(id, origin);
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    return NextResponse.json({ product }, { status: 200 });
  } catch (error) {
    console.error("GET /api/v1/products/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to fetch product" },
      { status: 500 }
    );
  }
}
