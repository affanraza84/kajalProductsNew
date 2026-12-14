import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rateLimit";
import {
  createCustomOrder,
  listUserCustomOrders,
} from "@/services/customOrderService";
import { createCustomOrderSchema } from "@/validations/customOrder";
import { orderQuerySchema } from "@/validations/order";
import { apiSuccess, handleRouteError } from "@/utils/apiResponse";

export async function GET(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
    const { searchParams } = new URL(request.url);
    const parsed = orderQuerySchema.parse({
      page: searchParams.get("page") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });

    const result = await listUserCustomOrders(authUser.userId, {
      page: parsed.page,
      limit: parsed.limit,
    });

    return apiSuccess(result, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
    await enforceRateLimit(request, "custom-order", 10, 60_000, authUser.userId);
    const body = await request.json();
    const parsed = createCustomOrderSchema.parse(body);
    const customOrder = await createCustomOrder(authUser.userId, parsed);
    return apiSuccess({ customOrder }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
