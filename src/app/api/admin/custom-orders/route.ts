import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { listAllCustomOrdersAdmin } from "@/services/customOrderService";
import { CUSTOM_ORDER_STATUSES, CustomOrderStatus } from "@/models/CustomOrder";
import { handleRouteError } from "@/utils/apiResponse";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status");

    const status =
      statusParam &&
      (CUSTOM_ORDER_STATUSES as readonly string[]).includes(statusParam)
        ? (statusParam as CustomOrderStatus)
        : undefined;

    const result = await listAllCustomOrdersAdmin({ status });
    return NextResponse.json(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
