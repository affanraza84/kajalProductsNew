import { NextRequest } from "next/server";
import { POST as checkoutPost } from "@/app/api/orders/checkout/route";

/**
 * Legacy endpoint preserved for compatibility; delegates directly to
 * authenticated, server-calculated `/api/orders/checkout`.
 */
export async function POST(request: NextRequest) {
  return checkoutPost(request);
}
