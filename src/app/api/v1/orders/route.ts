import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rateLimit";
import { createOrder, listUserOrders } from "@/services/orderService";
import { createOrderSchema, orderQuerySchema } from "@/validations/order";
import { apiSuccess, handleRouteError } from "@/utils/apiResponse";

export async function GET(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
    const { searchParams, origin } = new URL(request.url);
    const parsed = orderQuerySchema.parse({
      page: searchParams.get("page") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });

    const result = await listUserOrders(authUser.userId, {
      page: parsed.page,
      limit: parsed.limit,
      origin,
    });

    return apiSuccess(result, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
    await enforceRateLimit(request, "create-order", 15, 60_000, authUser.userId);
    const { origin } = new URL(request.url);
    const body = await request.json();
    const parsed = createOrderSchema.parse(body);

    const headerKey = request.headers.get("idempotency-key")?.trim();
    const idempotencyKey = parsed.idempotencyKey || headerKey || undefined;

    const { order, reused } = await createOrder(
      authUser.userId,
      {
        items: parsed.items,
        addressId: parsed.addressId,
        shippingAddress: parsed.shippingAddress,
        customerName: parsed.customerName,
        customerEmail: parsed.customerEmail,
        customerPhone: parsed.customerPhone,
        idempotencyKey,
        platform: parsed.platform,
      },
      origin
    );

    return apiSuccess({ order, reused }, reused ? 200 : 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
