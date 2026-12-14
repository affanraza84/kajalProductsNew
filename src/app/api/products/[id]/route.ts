import { NextRequest } from "next/server";
import { GET as v1ProductByIdGet } from "@/app/api/v1/products/[id]/route";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return v1ProductByIdGet(request, context);
}
