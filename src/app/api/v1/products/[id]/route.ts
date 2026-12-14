import { NextRequest } from "next/server";
import mongoose from "mongoose";
import { getProductById } from "@/services/productService";
import { apiError, apiSuccess, handleRouteError } from "@/utils/apiResponse";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { origin } = new URL(request.url);

    if (!id || id.trim().length === 0) {
      return apiError("BAD_REQUEST", "Product identifier is required", 400);
    }

    if (id.length === 24 && !/^[0-9a-fA-F]{24}$/.test(id) && !id.includes("-")) {
      return apiError("BAD_REQUEST", "Invalid product identifier format", 400);
    }

    if (/^[0-9a-fA-F]{24}$/.test(id) && !mongoose.Types.ObjectId.isValid(id)) {
      return apiError("BAD_REQUEST", "Invalid product ObjectId", 400);
    }

    const product = await getProductById(id, origin);
    if (!product) {
      return apiError("NOT_FOUND", "Product not found", 404);
    }

    return apiSuccess({ product }, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}
