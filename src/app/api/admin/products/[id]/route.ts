import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import { requireAdmin } from "@/lib/auth";
import { handleRouteError } from "@/utils/apiResponse";
import Product from "@/models/Product";
import { parseIngredients, serializeProduct } from "@/lib/productService";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(request);
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }
    const body = await request.json();
    const updates: Record<string, unknown> = {};

    if (body.name ?? body.title) updates.name = body.name ?? body.title;
    if (body.description !== undefined) updates.description = body.description;
    if (body.priceInPaise !== undefined) {
      updates.priceInPaise = Math.round(Number(body.priceInPaise));
    } else if (body.price !== undefined) {
      updates.priceInPaise = Math.round(Number(body.price) * 100);
    }
    if (body.category !== undefined) updates.category = body.category;
    if (body.ingredients !== undefined) {
      updates.ingredients = parseIngredients(body.ingredients);
    }
    if (body.images !== undefined) updates.images = body.images;
    else if (body.image !== undefined) updates.images = [body.image];
    if (body.isFeatured !== undefined) updates.isFeatured = Boolean(body.isFeatured);
    if (body.isAvailable !== undefined) updates.isAvailable = Boolean(body.isAvailable);
    if (body.stock !== undefined) updates.stock = Math.floor(Number(body.stock));

    await dbConnect();
    const updated = await Product.findByIdAndUpdate(id, updates, { new: true });
    if (!updated) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const { origin } = new URL(request.url);
    return NextResponse.json({ product: serializeProduct(updated, origin) });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(request);
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }
    await dbConnect();
    const deleted = await Product.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
