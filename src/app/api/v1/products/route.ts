import { NextRequest } from "next/server";
import { getActiveProducts } from "@/services/productService";
import { productQuerySchema } from "@/validations/product";
import { apiSuccess, handleRouteError } from "@/utils/apiResponse";

export async function GET(request: NextRequest) {
  try {
    const { searchParams, origin } = new URL(request.url);
    const parsed = productQuerySchema.parse({
      category: searchParams.get("category") ?? undefined,
      featured: searchParams.get("featured") ?? undefined,
      search: searchParams.get("search") ?? undefined,
      page: searchParams.get("page") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });

    const result = await getActiveProducts({
      category: parsed.category,
      featured: parsed.featured,
      search: parsed.search,
      page: parsed.page,
      limit: parsed.limit,
      origin,
    });

    return apiSuccess(result, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}
