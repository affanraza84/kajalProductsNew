import { NextRequest } from "next/server";
import { GET as v1ProductsGet } from "@/app/api/v1/products/route";

export async function GET(request: NextRequest) {
  return v1ProductsGet(request);
}
