import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { transitionOrderStatus } from "@/services/orderService";
import { updateOrderStatusSchema } from "@/validations/order";
import { handleRouteError } from "@/utils/apiResponse";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(request);
    const { id } = await context.params;
    const { origin } = new URL(request.url);
    const body = await request.json();
    const parsed = updateOrderStatusSchema.parse({
      orderStatus: body.orderStatus ?? body.status,
    });

    const order = await transitionOrderStatus(id, parsed.orderStatus, origin);
    return NextResponse.json({ order });
  } catch (error) {
    return handleRouteError(error);
  }
}
