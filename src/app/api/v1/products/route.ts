import { NextRequest, NextResponse } from "next/server";
import { getActiveProducts } from "@/lib/productService";
import { ProductCategory } from "@/models/Product";

export async function GET(request: NextRequest) {
  try {
    const { searchParams, origin } = new URL(request.url);
    const categoryParam = searchParams.get("category");
    const featuredParam = searchParams.get("featured");
    const search = searchParams.get("search") ?? undefined;
    const pageParam = searchParams.get("page");
    const limitParam = searchParams.get("limit");

    let category: ProductCategory | undefined;
    if (categoryParam) {
      if (categoryParam !== "cake" && categoryParam !== "cookie") {
        return NextResponse.json(
          { error: "Invalid category. Expected 'cake' or 'cookie'." },
          { status: 400 }
        );
      }
      category = categoryParam;
    }

    const page = pageParam ? Number(pageParam) : 1;
    const limit = limitParam ? Number(limitParam) : 24;

    if (Number.isNaN(page) || page < 1 || Number.isNaN(limit) || limit < 1) {
      return NextResponse.json(
        { error: "Invalid pagination parameters." },
        { status: 400 }
      );
    }

    const result = await getActiveProducts({
      category,
      featured: featuredParam === "true",
      search,
      page,
      limit,
      origin,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("GET /api/v1/products error:", error);
    return NextResponse.json(
      { error: "Failed to fetch products" },
      { status: 500 }
    );
  }
}
