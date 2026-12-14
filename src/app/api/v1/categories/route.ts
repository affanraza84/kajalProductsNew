import { NextResponse } from "next/server";
import { getCategories } from "@/lib/productService";

export async function GET() {
  try {
    const categories = await getCategories();
    return NextResponse.json({ categories }, { status: 200 });
  } catch (error) {
    console.error("GET /api/v1/categories error:", error);
    return NextResponse.json(
      { error: "Failed to fetch categories" },
      { status: 500 }
    );
  }
}
