import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { listUserOrders } from "@/services/orderService";
import { handleRouteError } from "@/utils/apiResponse";

export async function GET(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
    const { origin } = new URL(request.url);
    const result = await listUserOrders(authUser.userId, { origin });
    return NextResponse.json(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
